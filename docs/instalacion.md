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

> Una base **nueva** queda completa en el primer arranque, sin errores (corregido en la auditoría, R2).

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

El script hace `git pull` y `npm install --omit=dev`, comprueba la licencia, genera el frontend ofuscado en `frontend-dist/`, hace `pm2 restart bunnydjpos` y prueba `/api/health`. Las migraciones corren solas al reiniciar. Si la licencia no es válida, **no reinicia**: la versión anterior sigue en línea.

### Licencia y frontend ofuscado (protección contra copias)

- **Licencia.** DJPOS solo atiende los dominios de la línea `LICENCIA=…` de `backend/.env`, firmada con la llave privada del autor (Ed25519; la misma de DAMACore, pero la licencia dice `producto: djpos` y no sirve en DAMACore ni al revés). Con otro dominio, o sin licencia, todo responde «Licencia no válida» (503). La de djmpos.com no vence. El webhook de Bold siempre entra.
- Sin licencia, DJPOS solo funciona en el propio equipo (`http://localhost:3001`, sin proxy): así siguen funcionando `iniciar-todo.bat` y las pruebas.
- Se emite en el equipo del autor (la llave está en `C:\Users\jlman\.damacore-licencias\privada.txt`, fuera de los repositorios):
  ```powershell
  node "C:\Users\jlman\OneDrive\Escritorio\DJMPOS\Ordena y Bold\ordena-erp\deploy\emitir-licencia.js" C:\Users\jlman\.damacore-licencias\privada.txt djmpos.com,www.djmpos.com 0 --producto=djpos
  ```
  y la línea que imprime se agrega a `~/bunnydjpos/backend/.env` (el programa la toma sola en menos de un minuto). Comprobarla: `cd ~/bunnydjpos/backend && node licencia.js --comprobar`.
  Si DJPOS se publica en otro dominio, hay que emitir una licencia que lo incluya.
- **Frontend ofuscado.** `backend/scripts/ofuscar-frontend.js` copia `frontend/` a `frontend-dist/` (fuera de git) sin comentarios y con el JavaScript comprimido y las variables internas renombradas; los nombres globales se conservan porque los usan los `onclick`. El servidor sirve `frontend-dist/` si existe; en el PC, sin esa carpeta, sirve el original. Usa `esbuild` (dependencia opcional del backend).
- Código: `backend/licencia.js`, `backend/scripts/ofuscar-frontend.js`, `deploy.sh`.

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
### Desde el super admin, sin SSH

- **🖥️ Servidor**: rendimiento de la máquina y de la base, consultas lentas, tablas que el código ya no usa (se borran con respaldo en `backend/respaldos/tablas`),
  apps de pm2 con **Reiniciar · Apagar · Prender** (DJPOS solo se reinicia) y **Espacio en disco**: vaciar registros de pm2, limpiar la caché de npm,
  borrar paquetes `.tar.gz` viejos (por ejemplo `~/plaza-anteriores`) y mover a respaldo las imágenes que nadie usa (`backend/respaldos/uploads`, se pueden devolver).
- **📱 Apps**: todas las apps de la plataforma con el estado de sus procesos.
- Lo que necesita `sudo` sigue por SSH: `sudo journalctl --vacuum-size=50M` y `sudo apt clean && sudo apt autoremove`.

### Respaldo de la base

```bash
mysqldump -u <usuario> -p --single-transaction bunnydjpos | gzip > ~/respaldos/bunnydjpos-$(date +%F).sql.gz
```
