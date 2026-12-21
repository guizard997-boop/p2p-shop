# Запуск
1. `npm install`
2. Скопируйте `.env.example` в `.env`, впишите BASE_URL (ваш домен с https), FP_MERCHANT_ID и FP_SECRET из кабинета FreedomPay.
3. Положите видео в папку `videos/` с именами из `catalog.json` (поле file).
4. В кабинете FreedomPay укажите Result URL: `https://ваш-домен/fp/result`.
5. `npm start` (на сервере лучше через pm2).

# Добавить категорию/видео
Правьте `catalog.json`: категория = {"id": номер, "videos": [...]}. На сайте показывается только номер.

# Язык
Переключатель RU/EN вверху страниц, тексты в `public/i18n.js`.
