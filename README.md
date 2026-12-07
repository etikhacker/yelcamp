# YellCamp

YellCamp — Azərbaycanın gəzməli-görməli yerlərini kəşf etmək, rezervasiya etmək və rəy bildirmək üçün hazırlanmış full-stack veb tətbiqidir. Backend Express + MongoDB, frontend isə sadə HTML/CSS/JavaScript (ES modulları) ilə qurulub.

## Texnologiyalar

- **Backend:** Node.js, Express 4, MongoDB (Mongoose)
- **Auth:** express-session + connect-mongo, bcrypt
- **Təhlükəsizlik:** Helmet (CSP), CSRF qoruma, express-mongo-sanitize, express-rate-limit, multer validasiyası
- **Frontend:** Vanilla HTML/CSS/JS (ES modules), Leaflet (xəritə)
- **Test:** Jest + Supertest

## Quraşdırma

```bash
npm install
cp .env.example .env
# .env faylında dəyərləri özünüzə uyğun dəyişdirin
```

## Mühit dəyişənləri

`.env.example` faylında nümunə var:

```env
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/yellcamp
SESSION_SECRET=change-this-secret-in-production
NODE_ENV=development

ADMIN_EMAIL=admin@yellcamp.az
ADMIN_PASSWORD=Admin123!
```

## İşə salma

```bash
# MongoDB işlədiyinə əmin olun
npm run seed   # ilkin admin və nümunə yerləri yaradır
npm start      # http://127.0.0.1:3000
```

Development rejimi:

```bash
npm run dev
```

## Testlər

Testlər lokal MongoDB (`yellcamp_test`) üzərində işləyir və Jest-in VM modulları ilə başladılır:

```bash
npm test
```

Test dəstləri: `auth`, `booking`, `payment`.

## Admin paneli

Admin istifadəçilər `/admin/*.html` səhifələrinə daxil ola bilər (statistika, yerlər, istifadəçilər, rezervasiyalar, rəylər). Admin olmayan istifadəçilər login səhifəsinə yönləndirilir.

## Təhlükəsizlik

- Helmet CSP (Leaflet və OpenStreetMap tile-ları üçün icazələr)
- CSRF: `sameSite` cookie + dəyişdirici sorğularda `Origin` və `X-Requested-With` yoxlaması
- Yükləmə: MIME + uzantı validasiyası, yalnız `.jpg/.jpeg/.png/.webp`
- Production-da error handler stack trace qaytarmır
- Auth, booking və payment endpoint-ləri üçün rate limiting
- Ownership yoxlaması (ID ilə başqasının datasına çıxış mümkün deyil)

## Struktur

```
server/        # Express backend (routes, controllers, models, middleware)
public/        # Frontend (HTML, CSS, JS, vendor)
admin-pages/   # Admin panel səhifələri
tests/         # Jest + Supertest testləri
```

## Lisenziya

Bu layihə şəxsi/öyrənmə məqsədilə hazırlanmışdır.
