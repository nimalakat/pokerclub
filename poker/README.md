# Табло покерного клуба «Чек это проигрыш»

Исходники находятся в этой папке; готовый автономный файл — `..\poker-club.html`.

## Сборка и проверка

Из папки `Chat-4`:

```powershell
multitool-node --skill websites site.cjs bundle poker-club-src/index.html poker-club.html
multitool-node --skill websites site.cjs check poker-club.html
multitool-node --skill websites verify.cjs poker-club.html
```

- Точка входа: `index.html`
- Стили: `styles.css`, `fonts.css`, шрифты в `assets/fonts/`
- Логика: `app.js`
- Готовый файл: `C:\Users\ASUS\Documents\MultiTool\HomeChats\Chat-4\poker-club.html`
- Внешние сети и регистрация не используются; данные турнира хранятся в `localStorage` браузера.
