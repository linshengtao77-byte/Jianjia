'use strict';

// Keep the standard upload-only demo intact. Use the same photo matching and
// cancellable scanner for the interview shortcut as for a file from the camera roll.
function addInterviewSamples() {
  const section = document.createElement('section');
  section.className = 'samples';
  section.setAttribute('aria-labelledby', 'sample-title');
  section.innerHTML = `
    <style>
      .samples { margin: 0 0 21px; }
      .samples h2 { font: 700 17px/1.4 var(--sans); margin: 0 0 12px; }
      .samples .choices { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; }
      .samples button { padding: 0; border-radius: 14px; border: 1px solid var(--line); background: var(--surface); overflow: hidden; font: 600 clamp(12px,3.4vw,15px)/1.5 var(--sans); color: var(--ink); }
      .samples img { display: block; width: 100%; height: clamp(85px,26vw,155px); object-fit: cover; background:white; }
      .samples span { display: block; padding: 10px 0; }
      .samples button:active, .samples button:focus-visible { border-color: var(--accent); background: var(--light); }
      .samples button:active { transform: scale(.98); }
      .home:has(.samples) .uploader { min-height: 148px; }
      .home:has(.samples) .upload-plus { width: 36px; height: 36px; font-size: 24px; }
      .samples p { color: var(--muted); margin: 10px 0 0; font-size: 12px; }
    </style>
    <h2 id="sample-title">点一张例图，试试比价</h2>
    <div class="choices"></div>
    <p>演示使用历史报价，实际价格以平台为准。</p>`;
  const labels = { headphones: '头戴式耳机', mouse: '罗技 G304', milk: '金典牛奶' };
  const status = $('upload-status');
  let loading = false;
  for (const id of Object.keys(labels)) {
    const sample = DEMO_DATA.find(item => item.id === id);
    if (!sample) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.sample = id;
    const img = new Image();
    img.alt = '';
    img.src = 'photos/' + sample.file;
    if (id === 'headphones') img.style.objectPosition = '82% center';
    const caption = document.createElement('span');
    caption.textContent = labels[id];
    button.append(img, caption);
    button.addEventListener('click', async () => {
      if (loading || $('scan-dialog').open) return;
      loading = true;
      const task = ++photoTask;
      status.hidden = false;
      status.textContent = '正在载入例图…';
      try {
        const response = await fetch(img.src, { cache: 'force-cache' });
        if (!response.ok) throw new Error('Missing sample photo');
        const blob = await response.blob();
        if (task === photoTask) void selectPhoto(blob);
      } catch {
        if (task === photoTask) status.textContent = '例图加载失败，请检查网络后重试。';
      } finally {
        loading = false;
      }
    });
    section.querySelector('.choices').append(button);
  }
  $('pick').before(section);
  document.querySelector('.disclosure').hidden = true;
}
addInterviewSamples();
