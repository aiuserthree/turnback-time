// 문장 복사, 보내기, 일정 파일 내려받기
const tell = (text) => { document.getElementById('done').textContent = text; };

export function fitMessage(text) {
  const box = document.getElementById('message');
  box.value = text;
  box.style.height = 'auto';
  box.style.height = `${box.scrollHeight + 2}px`;
}

async function copy() {
  const box = document.getElementById('message');
  box.select();
  try { await navigator.clipboard.writeText(box.value); tell('복사했습니다. 대화방에 붙여 넣으세요.'); } catch { tell('문장을 골라 두었습니다. 길게 눌러 복사하세요.'); }
}

// 보내기 창이 있으면 열고, 없으면 복사합니다. 화면에 적을 결과를 돌려줍니다.
export async function sendText(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return ''; }
  } catch (error) { if (error.name === 'AbortError') return ''; }
  try { await navigator.clipboard.writeText(text); return '복사했습니다'; } catch { return '복사하지 못했습니다'; }
}

// makeFile은 { name, text }를 돌려줍니다.
export function wireSend(makeFile) {
  document.getElementById('copy').addEventListener('click', copy);
  const share = document.getElementById('share');
  share.hidden = !navigator.share;
  share.addEventListener('click', async () => {
    try { await navigator.share({ text: document.getElementById('message').value }); } catch (error) { if (error.name !== 'AbortError') await copy(); }
  });
  document.getElementById('calendar')?.addEventListener('click', () => {
    const { name, text } = makeFile(new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''));
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' })), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    tell('일정 파일을 내려받았습니다. 열면 달력에 담깁니다.');
  });
}

// 보낼 문장에 넣을 주소. 파일로 열었을 때는 비웁니다.
export function pageUrl(path) {
  const { site, root } = document.body.dataset;
  const base = site || (location.protocol.startsWith('http') ? new URL(root, location.href).href.replace(/\/$/, '') : '');
  return base ? `${base}/${path}` : '';
}
