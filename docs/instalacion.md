# Instalación y operación de DJPOS

Reemplaza a `INSTALACION_COMPLETA.md`, `INSTALACION_FASE1.md` y `DEPLOY_MANUAL.md`, que describían PostgreSQL, esquemas antiguos y una IP que ya no existe.

## En el PC (desarrollo)

Requisitos: Node.js 20 o superior, XAMPP (MariaDB) o MariaDB como servicio de Windows, Git.

1. Base de datos: crear la base `bunnydjpos` (utf8mb4) y cargar el esquema:
   ```
   mysql -u root bunnydjpos < backend/schema_mariadb.sql
   ```
   Las columnas y tablas que faltan las agrega el propio servidor al arrancar (`runMigrations` y cada módulo de `routes/`).
2. Variables: copiar `backend/.env.example` a `backend/.env` y completar al menos `DB_*`, `JWT_SECRET` (una cadena larga y aleatoria),
   `SUPERADMIN_EMAIL` y `SUPERADMIN_PASS` (solo para crear el super admin la primera vez; después se borra la clave del archivo).
   Las demás variables están en [conectores.md](conectores.md#variables-de-entorno).
3. Dependencias: `cd backend && npm install`.
4. Arrancar: doble clic en `iniciar-todo.bat` (enciende MariaDB si hace falta, abre el backend en el puerto 3001 y el portal en el navegador).
   Para apagar: `detener-todo.bat`.

> En una base **nueva**, el primer arranque deja errores de las tablas de peluquería (ver auditoría, R2). Reinicia una vez el backend y quedan bien.

## En producción

| Dato | Valor |
|---|---|
| Máquina | VM `bunnydjpos-prod` en Google Cloud (Compute Engine) |
| Usuario de las apps | `bunnyburgerdj` (se entra por SSH con el usuario `admin` y se cambia con `sudo -u bunnyburgerdj -i`) |
| Código | `~/bunnydjpos/` · variables en `~/bunnydjpos/backend/.env` · fotos en `uploads/` |
| Proceso | PM2, nombre `bunnydjpos`, puerto 3001 |
| Web | nginx (`/etc/nginx/sites-available/`) con certificado de certbot para djmpos.com |
| Base | MariaDB local, base `bunnydjpos`, usuario propio de la app (nunca `root`) |

### Actualizar

Después de fusionar los cambios en `main` en GitHub:

```bash
sudo -u bunnyburgerdj -i bash /home/bunnyburgerdj/bunnydjpos/deploy.sh
```

El script hace `git pull`, `npm install --omit=dev`, `pm2 restart bunnydjpos` y prueba `/api/health`. Las migraciones corren solas al reiniciar.

### Comandos útiles

```bash
pm2 status                       # procesos
pm2 logs bunnydjpos --lines 100  # registros
pm2 restart bunnydjpos           # reiniciar
curl -s http://localhost:3001/api/health
sudo systemctl status nginx
```

**No** usar `pm2 update` ni `pm2 kill`: el 2026-11-20 tumbó djmpos.com y la tienda de Mary'Velas. Si PM2 queda caído:
`sudo systemctl restart pm2-bunnyburgerdj`. El aviso «In-memory PM2 is out-of-date» es informativo y se ignora.

### Respaldo de la base

```bash
mysqldump -u <usuario> -p --single-transaction bunnydjpos | gzip > ~/respaldos/bunnydjpos-$(date +%F).sql.gz
```
