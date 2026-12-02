/* Заявка «Хочу такую»: короткая форма у вещи из каталога.
   Сайт ничего не отправляет и не хранит: форма только собирает текст сообщения,
   а посетитель сам отправляет его во ВКонтакте (текст копируется) или письмом.
   Без JavaScript у карточки остаётся обычная ссылка mailto. */
(() => {
  'use strict';
  const EMAIL = 'art13studio@vk.com';
  const VK_CHAT = 'https://vk.me/arts13studio';
  const TG_CHAT = 'https://t.me/Art13th';
  const SITE = 'https://arts13studio.github.io';

  // Закреплённая кнопка связи на телефоне (показывается CSS только на узком экране).
  if (!document.querySelector('.floating-contact')) {
    const fab = document.createElement('a');
    fab.className = 'floating-contact';
    fab.href = VK_CHAT;
    fab.target = '_blank';
    fab.rel = 'noopener';
    fab.textContent = 'Написать нам';
    fab.setAttribute('aria-label', 'Написать нам во ВКонтакте');
    document.body.append(fab);
    const toggle = () => fab.classList.toggle('is-visible', window.scrollY > 500);
    addEventListener('scroll', toggle, { passive: true }); toggle();
  }

  const links = document.querySelectorAll('.catalog-discuss, [data-order-item]');
  if (!links.length || typeof HTMLDialogElement !== 'function') return;

  const dialog = document.createElement('dialog');
  dialog.className = 'order-sheet';
  dialog.setAttribute('aria-labelledby', 'order-sheet-title');
  dialog.innerHTML = `
    <form method="dialog" class="order-sheet-form" novalidate>
      <button type="submit" class="order-sheet-close" value="close" aria-label="Закрыть">×</button>
      <p class="order-sheet-eyebrow">Заявка на вещь</p>
      <h2 id="order-sheet-title" data-order-title></h2>
      <p class="order-sheet-ref" data-order-ref></p>
      <p class="order-sheet-limited" data-order-limited hidden></p>
      <fieldset class="order-sheet-choice">
        <legend>Цвет вещи</legend>
        <label><input type="radio" name="color" value="чёрный" checked /> Чёрный</label>
        <label><input type="radio" name="color" value="белый" /> Белый</label>
        <label><input type="radio" name="color" value="подскажите" /> Подскажите</label>
      </fieldset>
      <div class="order-sheet-row">
        <label>Размер
          <select name="size">
            <option value="не знаю — помогите подобрать">Не знаю, подберём</option>
            <option>XS</option><option>S</option><option selected>M</option><option>L</option>
            <option>XL</option><option>2XL</option><option>3XL</option>
          </select>
        </label>
        <label>Количество
          <input type="number" name="qty" value="1" min="1" max="999" inputmode="numeric" />
        </label>
      </div>
      <fieldset class="order-sheet-choice">
        <legend>Где принт</legend>
        <label><input type="radio" name="place" value="как на макете" checked /> Как на макете</label>
        <label><input type="radio" name="place" value="на груди" /> На груди</label>
        <label><input type="radio" name="place" value="на спине" /> На спине</label>
      </fieldset>
      <label>Комментарий <span>необязательно</span>
        <textarea name="note" rows="2" placeholder="Своя надпись, срок, подарок…"></textarea>
      </label>
      <label>Как к вам обращаться <span>необязательно</span>
        <input type="text" name="name" autocomplete="given-name" />
      </label>
      <div class="order-sheet-actions">
        <button type="button" class="order-sheet-vk" data-order-send="vk">Написать во ВКонтакте</button>
        <button type="button" class="order-sheet-tg" data-order-send="tg">Написать в Telegram</button>
        <button type="button" class="order-sheet-mail" data-order-send="mail">Отправить на почту</button>
      </div>
      <p class="order-sheet-status" data-order-status role="status" aria-live="polite"></p>
      <p class="order-sheet-note">Футболка с принтом обычно стоит от 1 500 до 5 000 ₽ — зависит от размера и способа печати. Доставка по России: СДЭК или Ozon Доставка.<br />Заявка ни к чему не обязывает. Ответим, подтвердим наличие основы, размер, стоимость и срок — оплата только после согласования. <a href="${SITE}/order/">Как проходит заказ</a></p>
    </form>`;
  document.body.append(dialog);

  const form = dialog.querySelector('form');
  const status = dialog.querySelector('[data-order-status]');
  let item = null;
  let opener = null;

  function readItem(link) {
    const card = link.closest('[data-reference], article');
    const title = link.dataset.orderItem || card?.querySelector('h2, h3')?.textContent.trim() || 'Вещь из каталога';
    const ref = link.dataset.orderRef || card?.dataset.reference || '';
    const anchor = card?.id ? `${SITE}/clothing/#${card.id}` : location.href.split('?')[0];
    const limited = Number(card?.dataset.limited || 0);
    return { title, ref, url: anchor, limited };
  }

  function message() {
    const d = new FormData(form);
    const lines = [
      `Здравствуйте! Хочу заказать «${item.title}»${item.ref ? ` (${item.ref})` : ''}.`,
      `Цвет: ${d.get('color')}`,
      `Размер: ${d.get('size')}`,
      `Количество: ${Math.min(item.limited || 999, Math.max(1, parseInt(d.get('qty'), 10) || 1))}`,
      `Принт: ${d.get('place')}`,
    ];
    const note = String(d.get('note') || '').trim();
    const name = String(d.get('name') || '').trim();
    if (note) lines.push(`Комментарий: ${note}`);
    lines.push(`Ссылка: ${item.url}`);
    if (name) lines.push(`Меня зовут ${name}.`);
    return lines.join('\n');
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* запасной способ ниже */ }
    const area = document.createElement('textarea');
    area.value = text; area.setAttribute('readonly', ''); area.style.cssText = 'position:fixed;opacity:0';
    dialog.append(area); area.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    area.remove(); return ok;
  }

  dialog.addEventListener('click', async (event) => {
    if (event.target === dialog) { dialog.close(); return; }
    const send = event.target.closest('[data-order-send]');
    if (!send) return;
    const text = message();
    if (send.dataset.orderSend === 'mail') {
      const subject = `Заказ: ${item.title}${item.ref ? ` — ${item.ref}` : ''}`;
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
      status.textContent = 'Открываем почту — письмо уже заполнено, осталось нажать «Отправить».';
      return;
    }
    const tg = send.dataset.orderSend === 'tg';
    const where = tg ? 'Telegram' : 'ВКонтакте';
    const copied = await copy(text);
    window.open(tg ? TG_CHAT : VK_CHAT, '_blank', 'noopener');
    status.textContent = copied
      ? `Текст заявки скопирован. Вставьте его в сообщение в ${where} и отправьте.`
      : `Откройте чат в ${where} и перечислите выбранное: вещь, цвет, размер и количество.`;
  });

  dialog.addEventListener('close', () => { opener?.focus(); });

  form.querySelector('[name=qty]').addEventListener('change', (event) => {
    const max = Number(event.target.max) || 999;
    event.target.value = Math.min(max, Math.max(1, parseInt(event.target.value, 10) || 1));
  });

  links.forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      item = readItem(link);
      opener = link;
      form.reset();
      status.textContent = '';
      dialog.querySelector('[data-order-title]').textContent = item.title;
      dialog.querySelector('[data-order-ref]').textContent = item.ref ? `Код дизайна: ${item.ref}` : '';
      const limitedNote = dialog.querySelector('[data-order-limited]');
      const qty = form.querySelector('[name=qty]');
      limitedNote.hidden = !item.limited;
      limitedNote.textContent = item.limited === 1
        ? 'Limited: всего 3 экземпляра в мире, для заказа остался один.'
        : 'Limited: всего 3 экземпляра в мире — больше этот дизайн не печатается.';
      qty.max = item.limited || 999;
      dialog.showModal();
    });
  });
})();
