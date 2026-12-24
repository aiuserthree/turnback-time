// 셈에 쓰는 파일(assets/data.js, assets/app.js)이 늦거나 오지 않으면 화면에 알립니다. 첫 HTML에 그대로 들어갑니다.
(() => {
  const box = document.getElementById('load');
  const say = (text) => { box.textContent = text; box.hidden = false; };
  const slow = setTimeout(() => say('셈에 쓸 자료를 아직 읽고 있습니다. 다 읽을 때까지는 값을 바꿔도 답이 바뀌지 않습니다.'), 3000);
  const fail = (event) => {
    if (!(event.target.src ?? event.filename ?? '').includes('/assets/')) return;
    clearTimeout(slow);
    say(`셈에 쓸 자료를 읽지 못했습니다. 지금 보이는 답은 ${box.dataset.at} 출발로 셈한 값이고, 바꿀 수 없습니다. `);
    // 바꿔도 따라오지 않는 답을 믿지 않도록 고르는 칸을 잠급니다.
    for (const e of document.querySelectorAll('main input, main select, main button')) e.disabled = true;
    const again = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: '다시 읽기' });
    again.addEventListener('click', () => location.reload());
    box.append(again);
  };
  addEventListener('error', fail, true);
  window.turnbackReady = () => { clearTimeout(slow); removeEventListener('error', fail, true); box.hidden = true; };
})();
