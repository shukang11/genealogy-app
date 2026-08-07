/**
 * ResourceManager — project-level user image assets.
 *
 * Owns the `<projectPath>/resources/` directory:
 *   - addResource  : hash-named write with content-derived extension + dedup
 *   - removeResource: delete a file (caller must confirm zero references first)
 *   - listResources : sorted filenames
 *   - validatePhotos : check every person.photos points at an existing file
 *   - countReferences: how many persons.photos reference a filename
 *
 * Implements the maintenance-admin-rebuild decision: project-level shared,
 * hash-named resources (arch D3).
 */

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import type { ProjectData, ValidationResult } from "./types";

const SUPPORTED_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "svg"] as const;
type ImageExt = (typeof SUPPORTED_EXTENSIONS)[number];

/**
 * Detect the image extension from magic bytes / content.
 * Returns null when the content is not a recognized image type.
 */
function detectExtension(buffer: Uint8Array, fallbackName?: string): ImageExt | null {
  const head = buffer.subarray(0, 16);
  const bytes = Array.from(head);

  const is = (hex: string[]) =>
    hex.every((h, i) => bytes[i] === parseInt(h, 16));

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (is(["89", "50", "4E", "47", "0D", "0A", "1A", "0A"])) return "png";
  // JPEG: FF D8 FF
  if (is(["FF", "D8", "FF"])) return "jpg";
  // GIF: 47 49 46 38 ("GIF8")
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "webp";
  // SVG: starts with "<?xml" or "<svg" or XML declaration; sniff as text.
  // Buffer (not Uint8Array.toString, which ignores the encoding arg) decodes ASCII.
  const ascii = Buffer.from(head).toString("ascii");
  if (
    bytes[0] === 0x3c && // "<"
    (ascii.startsWith("<?xml") || ascii.startsWith("<svg"))
  ) return "svg";

  // Fallback: use a provided filename extension when content is ambiguous
  // (e.g. an SVG served without a leading declaration).
  if (fallbackName) {
    const ext = extname(fallbackName).replace(/^\./, "").toLowerCase() as ImageExt;
    if ((SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) return ext;
  }

  return null;
}

export class ResourceManager {
  private projectPath: string;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
  }

  /** Absolute path to the project resources directory. */
  resourceDir(): string {
    return join(this.projectPath, "resources");
  }

  /**
   * C1: Hash-named write into <projectPath>/resources/.
   *
   * Returns the project-relative path "resources/<name>".
   * `path` takes precedence over `buffer`. Extension is content-derived.
   * Identical content re-uploads dedupe to the existing file.
   */
  async addResource(input: {
    path?: string;
    buffer?: Uint8Array;
    filename?: string;
  }): Promise<string> {
    if (!input.path && !input.buffer) {
      throw new Error("addResource requires either path or buffer");
    }

    let buffer: Uint8Array;
    if (input.path) {
      buffer = readFileSync(input.path);
    } else {
      buffer = input.buffer!;
    }

    const ext = detectExtension(buffer, input.filename);
    if (!ext) {
      throw new Error("仅支持图片文件");
    }

    const digest = createHash("sha256").update(buffer).digest("hex");
    const baseName = digest.slice(0, 12);
    // _uniqueTarget may resolve to <hash>-<n>.<ext> on a collision, or to the
    // existing file on an identical-content dedupe — return that actual name.
    const target = this._uniqueTarget(baseName, ext, buffer);

    mkdirSync(this.resourceDir(), { recursive: true });
    writeFileSync(target, buffer);

    return `resources/${basename(target)}`;
  }

  /**
   * C2: Delete <projectPath>/resources/<filename>; returns false if absent.
   * Rejects any filename that would resolve outside the resources directory
   * (path traversal via separators or `..`).
   */
  removeResource(filename: string): boolean {
    const dir = resolve(this.resourceDir());
    const target = resolve(dir, filename);
    if (dirname(target) !== dir) return false;
    if (!existsSync(target)) return false;
    rmSync(target, { force: true });
    return true;
  }

  /** C3: List all filenames under resources/, ascending (files only). */
  listResources(): string[] {
    if (!existsSync(this.resourceDir())) return [];
    return readdirSync(this.resourceDir())
      .filter((f) => statSync(join(this.resourceDir(), f)).isFile())
      .sort();
  }

  /** C6a: Validate every person.photos points at an existing resources file. */
  validatePhotos(data: ProjectData): ValidationResult[] {
    const results: ValidationResult[] = [];
    const dir = this.resourceDir();

    for (const gen of data.generations) {
      for (const person of gen.persons) {
        const photos = person.photos;
        if (!photos || photos.length === 0) continue;
        for (const f of photos) {
          const filename = f.startsWith("resources/") ? f.slice("resources/".length) : f;
          if (!existsSync(join(dir, filename))) {
            results.push({
              level: 3,
              type: "warning",
              category: "resources",
              message: `照片缺失: ${filename} (被 ${person.id} 引用)`,
            });
          }
        }
      }
    }

    return results;
  }

  /**
   * C6b: Count how many person.photos entries reference a given filename.
   * Used by the web layer to confirm zero references before deletion.
   */
  countReferences(data: ProjectData, filename: string): number {
    let count = 0;
    for (const gen of data.generations) {
      for (const person of gen.persons) {
        for (const f of person.photos ?? []) {
          const name = f.startsWith("resources/") ? f.slice("resources/".length) : f;
          if (name === filename) count++;
        }
      }
    }
    return count;
  }

  // ── private helpers ──────────────────────────────────────────────────

  /**
   * Resolve a non-colliding target path for `<baseName>.<ext>`.
   * If the target exists with identical bytes, reuse it (dedupe).
   * If it exists with different bytes (unreachable hash collision), append -<n>.
   */
  private _uniqueTarget(baseName: string, ext: ImageExt, buffer: Uint8Array): string {
    const candidate = (n: number) =>
      n === 0
        ? join(this.resourceDir(), `${baseName}.${ext}`)
        : join(this.resourceDir(), `${baseName}-${n}.${ext}`);

    let n = 0;
    for (;;) {
      const target = candidate(n);
      if (!existsSync(target)) return target;
      const existing = readFileSync(target);
      if (existing.length === buffer.length && existing.every((b, i) => b === buffer[i])) {
        // Identical content — return the existing path so the caller dedupes.
        return target;
      }
      n++;
    }
  }
}
