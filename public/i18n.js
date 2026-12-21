const T={
ru:{hero:'Лови спред. Зарабатывай на P2P 💸',sub:'Видеоуроки по P2P-арбитражу: связки, безопасность, практика. Оплатил — сразу скачал 🚀',cat:'Пакет',title:'Видеообучения',som:'сом',buy:'Купить',email:'Ваш email',pay:'Оплатить',cancel:'Отмена',err:'Ошибка',
 checking:'Проверяем оплату...',nf:'Заказ не найден',paid:'Оплачено',dl:'Скачать видео',
 keep:'Сохраните эту страницу, ссылка будет работать всегда.',notyet:'Оплата пока не подтверждена. Обновите страницу позже.',
 scan:'Отсканируйте QR в приложении MBANK и оплатите',amount:'Сумма',wait:'Ожидаем поступление оплаты...',failed:'Оплата не прошла'},
en:{hero:'Catch the spread. Earn on P2P 💸',sub:'P2P arbitrage video lessons: setups, safety, practice. Pay and download instantly 🚀',cat:'Pack',title:'Video courses',som:'KGS',buy:'Buy',email:'Your email',pay:'Pay',cancel:'Cancel',err:'Error',
 checking:'Checking payment...',nf:'Order not found',paid:'Paid',dl:'Download video',
 keep:'Save this page, the link will always work.',notyet:'Payment not confirmed yet. Refresh the page later.',
 scan:'Scan the QR in the MBANK app and pay',amount:'Amount',wait:'Waiting for the payment...',failed:'Payment failed'}};
let L=localStorage.lang||(navigator.language.startsWith('ru')?'ru':'en');
const t=k=>T[L][k];
const setLang=l=>{localStorage.lang=l;location.reload()};
document.documentElement.lang=L;
document.write('<div style="text-align:right;font-family:sans-serif"><a href="#" style="color:#f0b90b" onclick="setLang(\'ru\')">RU</a> | <a href="#" style="color:#f0b90b" onclick="setLang(\'en\')">EN</a></div>');
