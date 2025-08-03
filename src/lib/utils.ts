import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { invoke } from "@tauri-apps/api/core"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * 获取应用数据目录路径
 * 从 Tauri 后端获取应用数据目录的完整路径
 * @returns Promise<string> 应用数据目录路径
 */
export async function getAppDataDir(): Promise<string> {
  try {
    const appDataDir = await invoke<string>('get_app_data_dir')
    return appDataDir
  } catch (error) {
    console.error('Failed to get app data directory:', error)
    throw error
  }
}

/**
 * 打印应用数据目录信息
 * 获取并在控制台打印应用数据目录路径，用于调试
 */
export async function printAppDataDir(): Promise<void> {
  try {
    const appDataDir = await getAppDataDir()
    console.log('App data directory:', appDataDir)
    console.log('Database path:', `${appDataDir}/databases/`)
  } catch (error) {
    console.error('Failed to print app data directory:', error)
  }
}
