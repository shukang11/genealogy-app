/** @jsxImportSource hono/jsx */
/**
 * 数据校验错误提示条。
 *
 * P0 决策：读页面（列表/详情/世系图/总览）容忍校验错误，顶部只提示错误数；
 * 生成/导出仍走严格校验。这里只读 `issues`，不自己再跑校验。
 */
import type { ValidationResult } from "@genealogy/core";

export function IssueBanner({ issues }: { issues: ValidationResult[] }) {
  const errors = issues.filter((i) => i.type === "error");
  if (errors.length === 0) return null;
  const first = errors[0]?.message ?? "";
  return (
    <div class="error-banner" style="margin: 0 0 var(--sa-space-md);">
      <i class="fa-solid fa-circle-exclamation"></i>
      <div>
        <h4>项目有 {errors.length} 条校验错误</h4>
        <p>
          页面仍可读取；生成/导出会被严格校验拦住。{first ? `首条：${first}` : ""}
        </p>
      </div>
    </div>
  );
}
