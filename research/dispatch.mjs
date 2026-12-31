import {win32} from 'node:path';

// Adapter contract: select preserves drafts and waits for navigation.
// submitIfCurrent must recheck identity and draft state at dispatch, without retry.
export async function sendFromTablet(desktop, target, text) {
  const {deviceId, path, threadId} = target;
  if (!deviceId || !threadId || !win32.isAbsolute(path) || !text.trim())
    throw Error('缺少发送目标或内容');
  const destination = Object.freeze({deviceId,path,threadId});
  for (let attempt=0; attempt<3; attempt++) {
    const current = await desktop.current();
    if (!current || current.deviceId!==deviceId || current.locked)
      throw Error('目标电脑不可用');
    if (current.path===path && current.threadId===threadId) {
      if (current.hasDraft!==false || !current.canSend) throw Error('目标输入框有草稿或暂不可用');
      return desktop.submitIfCurrent(destination,text);
    }
    if (attempt<2) await desktop.select(destination);
  }
  throw Error('未能定位目标项目和会话，已保留平板草稿');
}
