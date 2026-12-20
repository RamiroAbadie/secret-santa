<p align="center">
  <img src="site/img/og.png" alt="Secret Santa: el amigo invisible sin vueltas" width="720">
</p>

<h1 align="center">🎅 Secret Santa</h1>

<p align="center">
  <b>El amigo invisible sin vueltas.</b><br>
  Armá el sorteo en un minuto, mandale a cada uno su link por WhatsApp y que nadie se entere de nada.<br>
  Gratis, sin registrarse, sin instalar nada y sin servidores que guarden nada.
</p>

<p align="center">
  <a href="https://ramiroabadie.github.io/secret-santa/"><b>👉 Usalo acá: ramiroabadie.github.io/secret-santa</b></a>
</p>

<p align="center">
  <img src="docs/home.png" alt="Portada" width="200">
  <img src="docs/regalo.png" alt="El regalo envuelto" width="200">
  <img src="docs/sorpresa.png" alt="La sorpresa" width="200">
  <img src="docs/carta.png" alt="La carta a Papá Noel" width="200">
</p>

---

## ¿Qué es?

Una web para organizar el **amigo invisible** con la familia, los amigos o el laburo. Es una Navidad bien de acá: a 35° a la sombra, con pan dulce, sidra y Papá Noel en ojotas.

- 🧭 **Guía paso a paso**: arma un sorteo de prueba con vos y recorre todo, hasta abrir un regalo. Se puede cerrar en cualquier momento y retomar desde el botón **Guía**.
- 🎁 **Cada uno abre su regalo desde su celu**, cuando quiera: confirma que es él, **tira del moño**, **rompe el papel** con el dedo y descubre a quién le regala.
- 🔗 **Un link personal por persona**, listo para mandar por WhatsApp. No hace falta estar todos juntos.
- 💑 **Exclusiones**: parejas que no se pueden tocar entre sí, o "Fulano no le regala a Mengano".
- 🔁 **Sin cruces** (que A no le regale a B y B a A) y opción de **una sola ronda** (A→B→C→…→A) para abrir los regalos en orden.
- 💰 **Presupuesto, fecha, lugar** y un mensaje del organizador, que se ven al abrir el regalo.
- 💌 **Carta a Papá Noel**: pistas o deseos que sólo ve quien te regala.
- 🙈 **Modo a ciegas**: ni el organizador puede espiar a quién le tocó a quién.
- ❄️ Nieve que **se derrite cuando la tocás**, papel picado, luces de Navidad y un sello del Polo Norte.

## ¿Cómo se usa?

### ⚡ Modo rápido (ideal para la familia)

1. Entrá a la web y tocá **Armar rápido**.
2. Completá el nombre del evento, la fecha y el presupuesto, y cargá a los participantes. Podés pegar la lista entera, por ejemplo: "Ana, Tomi y Juli".
3. Si hace falta, marcá las parejas o exclusiones.
4. Tocá **Sortear** y mandale a cada uno **su** link con el botón de WhatsApp.

### 🙈 Modo a ciegas (ideal para el laburo)

1. Tocá **Armar a ciegas** y mandá el **link de invitación** al grupo.
2. Cada participante escribe su **carta a Papá Noel**, elige una **palabra secreta** y te devuelve un link por privado.
3. Abrí esos links desde tu celu, o pegalos todos juntos en el buzón: las cartas se juntan solas.
4. Sorteá y mandá los links. Cada regalo se abre **sólo** en el celu de esa persona o con su palabra secreta, así que ni vos podés espiar.

## ¿Cómo funciona por dentro? (y por qué es privado)

- **No hay servidor ni base de datos.** Es un sitio 100% estático.
- **El sorteo viaja dentro de cada link**, después del `#`. Los navegadores nunca le mandan esa parte a ningún servidor, así que no queda ni en los registros del hosting ni en la vista previa de WhatsApp.
- **Todo va cifrado** con [WebCrypto](https://developer.mozilla.org/es/docs/Web/API/Web_Crypto_API), que ya viene en el navegador:
  - **Modo rápido:** el contenido se cifra con AES-GCM y la llave va en el mismo link. Mirando la URL no se puede leer nada, pero quien tiene el link puede abrirlo. Por eso la página nunca le muestra el resultado al organizador y pide confirmar "¿Sos vos?".
  - **Modo a ciegas:** cada participante genera en su celu un par de claves ECDH P-256. El organizador recibe sólo la clave pública, y cada regalo se cifra para esa clave: sin la clave privada no se abre. La clave privada queda guardada en el navegador del participante y, además, envuelta con su palabra secreta (PBKDF2 con 400.000 iteraciones + AES-GCM). Así puede abrir su regalo desde cualquier dispositivo.
- **El organizador guarda su sorteo sólo en su navegador** (`localStorage`), para poder reenviar un link si alguien lo pierde.
- **Sin cookies ni recursos externos:** las tipografías y los scripts están incluidos en el sitio y hay una Content-Security-Policy estricta.
- **Estadísticas anónimas con [GoatCounter](https://www.goatcounter.com):** se cuenta qué página se abrió y algunos eventos (sorteo creado, sorteo hecho, carta escrita, regalo abierto, guía empezada y terminada), siempre con un título fijo. Nunca se manda lo que va después del `#`, ni el título de la pestaña (que puede tener nombres), ni la dirección completa de la página anterior. Lo que pasa en el sorteo de prueba de la guía no se cuenta. Está en [`site/js/lib/stats.js`](site/js/lib/stats.js), y hay un test que intercepta todo lo que se manda y falla si aparece un nombre.

> **Límite honesto:** en los dos modos el organizador es quien hace el sorteo, así que podría hacer trampa. En el modo a ciegas lo que no puede es espiar.

## Correrlo en tu compu

Necesitás [Docker](https://docs.docker.com/get-docker/). Docker levanta lo mismo que se publica, servido igual que en GitHub Pages:

```bash
docker compose up --build
# abrí http://localhost:8080
```

Para correr los tests (unitarios + de punta a punta en Android, iPhone y escritorio, con Playwright y adentro de Docker):

```bash
docker compose run --rm --build test
```

Si querés guardar capturas de cada paso en `test-results/screens/`:

```bash
mkdir -p test-results/screens && SCREENSHOTS=1 docker compose run --rm --build test
```

**¿Sin Docker?** Como el sitio es estático, alcanza con cualquier servidor de archivos. Por ejemplo, `cd site && python3 -m http.server 8080` y abrís `http://localhost:8080`. Tiene que ser `localhost` o `https`, porque los navegadores sólo habilitan la criptografía en contextos seguros.

**¿Tu propia copia?** Cada push a `main` publica la imagen en GitHub Container Registry:

```bash
docker run -p 8080:8080 ghcr.io/ramiroabadie/secret-santa
```

## Estructura

```
site/                 ← la web (esto es exactamente lo que se publica)
  index.html          portada + taller del organizador
  regalo/             página donde se abre el regalo
  carta/              carta a Papá Noel (inscripción del modo a ciegas)
  css/styles.css      todo el estilo
  js/lib/             lógica: sorteo, cifrado, links, formato, estadísticas
  js/vendor/          script de GoatCounter (copia local)
  js/pages/           una por página
  js/fx/              nieve, papel picado y luces
  fonts/ img/         tipografías (OFL) e imágenes
tests/unit/           tests de la lógica (node --test)
tests/e2e/            tests de punta a punta en celular (Playwright)
docker/nginx.conf     nginx configurado como GitHub Pages
tools/make-images.js  genera las imágenes de vista previa e íconos
```

No tiene frameworks, dependencias en tiempo de ejecución ni paso de build: es HTML, CSS y JavaScript con módulos nativos. La única dependencia es Playwright, y sólo para los tests.

## Despliegue

Cada push a `main` dispara [GitHub Actions](.github/workflows/deploy.yml), que:

1. Construye la imagen y corre todos los tests contra el contenedor.
2. Si pasan, publica la carpeta `site/` en **GitHub Pages**.
3. Publica la imagen Docker en `ghcr.io/ramiroabadie/secret-santa`.

Costo: **$0**.

## Licencia

Código bajo licencia [MIT](LICENSE). Tipografías [Fraunces](https://github.com/undercasetype/Fraunces) y [Caveat](https://github.com/googlefonts/caveat) bajo [SIL Open Font License](site/fonts/).

Hecho a 35° a la sombra, en el hemisferio sur. 🩴🩴
