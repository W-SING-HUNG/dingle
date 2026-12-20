/**
 * 浏览器端下载与复制工具：统一处理 Blob 下载、ObjectURL 回收与剪贴板降级。
 */

/** 触发浏览器下载 Blob；ObjectURL 与临时链接在下载启动后 1 秒回收，避免提前释放中断下载 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

/** 以指定 MIME 类型下载纯文本；仅供本模块 downloadJson 复用 */
function downloadText(text: string, filename: string, mime = 'application/json;charset=utf-8') {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

/** 序列化 JSON 并下载为缩进文本文件 */
export function downloadJson(data: unknown, filename: string) {
  downloadText(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8');
}

/** 复制文本：优先异步剪贴板，失败时退回 execCommand，返回是否成功 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 继续尝试降级方案 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
