import { LevelSchema, ProjectDataSchema, type LevelData, type ProjectData } from '../core/index.ts';

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export type ImportResult =
  | { kind: 'level'; data: LevelData }
  | { kind: 'project'; data: ProjectData }
  | { kind: 'error'; message: string };

export async function parseImportedJsonFile(file: File): Promise<ImportResult> {
  try {
    const text = await file.text();
    const raw: unknown = JSON.parse(text);

    // 先嘗試當作單張 LevelData 解析
    const single = LevelSchema.safeParse(raw);
    if (single.success) {
      return { kind: 'level', data: single.data };
    }

    // 再嘗試當作整份 ProjectData 解析
    const proj = ProjectDataSchema.safeParse(raw);
    if (proj.success) {
      return { kind: 'project', data: proj.data };
    }

    return {
      kind: 'error',
      message: `格式驗證失敗：${single.error.issues[0]?.message ?? '未知結構錯誤'}`,
    };
  } catch (err) {
    return {
      kind: 'error',
      message: err instanceof Error ? err.message : 'JSON 解析失敗',
    };
  }
}

export async function devSaveData(
  filename: 'stages.json' | 'chunks.json',
  data: LevelData[],
): Promise<{ ok: boolean; message: string }> {
  if (!import.meta.env.DEV) {
    return { ok: false, message: 'Dev 直寫僅能在 npm run dev 本機開發模式使用，請改用 JSON 匯出。' };
  }
  try {
    const res = await fetch('/__dev/save-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, data }),
    });
    if (!res.ok) {
      return { ok: false, message: `寫入失敗 (${res.status})` };
    }
    return { ok: true, message: `已寫回 src/data/${filename}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : '網路請求失敗' };
  }
}
