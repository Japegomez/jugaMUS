# Requisitos - jugaMUS

> Documento generado el 06/05/2026. Revisado y refinado en sesión colaborativa a partir del documento original `MVP_Mus_App.docx`.

---

## 1. Visión y Objetivo

App móvil para jugadores de mus en España que permite encontrar contrincantes y organizar partidas, torneos y ligas (día/hora/lugar), con estadísticas de jugador. **No incluye lógica del juego.**

### Decisiones clave

- **Marca y legal (may. 2026):** nombre comercial **jugaMUS** (`APP_DISPLAY_NAME`; nombre en launcher vía `app.json`). Deep link scheme `jugamus`. Términos y privacidad con texto estático y disclaimer «Texto legal definitivo pendiente de revisión jurídica.» hasta revisión legal.
- **CI/CD (jun.–nov. 2026):** workflow reutilizable `quality.yml` (job `Quality`: `expo-doctor`, lint, tests, cobertura ≥60% líneas en `src/{utils,lib,services,hooks}`, `npm audit`). Escaneo de secretos separado: **gitleaks** en local (pre-commit Husky: `gitleaks protect --staged`) + **TruffleHog** en CI (`.github/workflows/secret-scan.yml`, `--results=verified,unknown`, push/PR a `develop`/`main`); no mezclar ambas en el mismo job. `eas.yml` en push a `main`: quality → tag `v{version}-{YYYYMMDD.HHmm}` → build Android/iOS → submit Play + TestFlight. `GITHUB_TOKEN` con mínimo privilegio: `contents: read` por defecto; `contents: write` solo en el job de etiquetado de release (`eas.yml`). Dependabot (npm + github-actions): version updates a **`develop`**, sin majors ni patch/minor del stack Expo/RN (upgrade de SDK con `npx expo upgrade`), grupos prod/dev + security, cooldown. Política de vulnerabilidades en `SECURITY.md`. Secrets GitHub: `EXPO_TOKEN`, `GOOGLE_PLAY_SERVICE_KEY_JSON`. EAS `production`: `GOOGLE_SERVICES_JSON`, `SENTRY_AUTH_TOKEN`, **`EXPO_PUBLIC_SUPABASE_URL`** / **`EXPO_PUBLIC_SUPABASE_ANON_KEY`**, **`EXPO_PUBLIC_INVITE_HOST`**, **`EXPO_PUBLIC_TURNSTILE_SITE_KEY`**. iOS: `ascAppId` `6775626292`.
- **Legal / Play (may. 2026):** URLs públicas de privacidad y eliminación de cuenta vía **GitHub Pages** (`docs/` en `main`, carpeta `/docs`). Contacto de soporte / seguridad: `japenago@gmail.com`. Package Android: `com.javiwacho.musapp`; slug EAS `musapp`.
- **Partidas (may. 2026):** el creador puede cancelar partidas en `planned` e `in_progress` desde la ficha (no hace falta ser participante). En web, las confirmaciones destructivas (cancelar, abandonar, aprobar resultado) usan **modales** en lugar de `Alert.alert`, que no es fiable en Expo Web. **Empezar partida (jul. 2026):** el creador puede pasar una partida `planned` a `in_progress` manualmente (sin modal de confirmación; sí aviso si la plantilla está incompleta); se fija `start_at` al instante actual.
- **Plantilla mixta (may. 2026):** en crear/editar se pueden añadir compañeros/rivales **por nombre** además de cuentas registradas; las plazas (UI, explore y cron) cuentan texto + confirmados (máx. 2 por equipo). El creador puede registrar marcador **sin validación rival** solo si no hay otros participantes con cuenta y la partida está **`in_progress`** (`record_match_result_direct`). Tras aprobar un resultado rival, un trigger en BD confirma el resultado y finaliza la partida (`018`).
- **Eliminación de cuenta (may.–ago. 2026):** derecho de supresión RGPD vía Edge Function `delete-account`. Se borran auth, perfil, avatar y datos personales (reportes, cola de notificaciones). El **historial compartido se anonimiza**, no se elimina: referencias de partidas, **ligas y torneos** (creador, parejas, retos, grants) pasan al perfil interno **Usuario eliminado** (sentinel) o a texto «Usuario eliminado» (mig. `023`–`025`, `105`). CORS de la función: orígenes de producción + loopback local (`localhost` / `127.0.0.1`) para desarrollo web.
- **Recuperación de contraseña (jul. 2026):** el email de reset redirige a `jugamus://auth/update-password` (debe estar en Redirect URLs de Supabase). Pantalla dedicada para nueva contraseña; errores visibles en web (sin depender de `Alert.alert`); tras éxito, cierre de sesión y CTA a login. No reutilizar la misma contraseña (`same_password` → 422). La sesión de recovery **no** exige contraseña actual.
- **Política de contraseña (ago. 2026):** mínimo 8 caracteres con mayúscula, minúscula, dígito y símbolo (Auth dashboard + `authPasswordSchema` / `AUTH_PASSWORD_HINT`). Cambio de contraseña en Editar perfil exige la actual (`current_password`) y mantiene la sesión.
- **CAPTCHA Turnstile (ago. 2026):** desafío al pulsar enviar en login, registro y recuperación (no OAuth). Site key `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (EAS `production`); secret y CAPTCHA activos en Supabase Auth. Expo Go: hostname `localhost`. Release nativo: `https://musapp-731e1.web.app/turnstile.html` (Firebase Hosting + rebuild con `react-native-webview`).
- **Notificaciones en perfil (may./jul./ago. 2026):** preferencias **push** («Todas») y por **evento** en perfil; sin notificaciones por correo; enlaces legales (términos, privacidad) en la misma pantalla. Eventos: unión; partida/torneo inicio, edición y cancelación (separados); resultado pendiente de validar; resultado pendiente de enviar (aviso ~5 h en curso); recordatorios 24 h y/o 2 h antes (chips multi-selección); **solicitudes de amistad** e **invitaciones a partidas** (`notify_on_friend_request` / `notify_on_match_invitation`, mig. `110`). `enqueue_notification` y `process-notifications` respetan `notify_push` + `notify_on_*` (migraciones `077`–`079`, `110`).
- **Branding (may. 2026):** icono y splash con diseño minimalista de baraja española (basto); color de fondo `#1a5f4a` en splash e icono adaptativo Android.
- **UI Ultra Limpio (may. 2026):** rediseño visual con tokens en `src/theme/` (fondo blanco, verde `#1A5F4A`, tipografía DM Sans). Listas principales (Mis partidas, Descubrir) con filas y punto de estado; previews con `ciudad · lugar`; cabecera Mis partidas sin contador de activas; FAB speed-dial encima de la tab bar; tab bar activa en verde brand.
- **Torneos (may. 2026):** eliminación directa con parejas mixtas (registradas + texto). Partidos del cuadro reutilizan `matches` (`tournament_id`, metadatos de ronda). FAB speed-dial: crear partida, torneo o liga. Cuadro visual en canvas SVG con resultados por enfrentamiento. Byes automáticos si faltan parejas para potencia de 2; **partidas bye no cuentan** en historial ni analíticas admin. Avance de ronda al confirmar resultado (incl. propagación bye y relleno parcial del cuadro); partido siguiente con `start_at = NOW()`. Torneo pasa a `finished` al cerrar la final (y el partido de 3º/4º si está activado). Organizador puede ser árbitro (sin jugar); registra resultado directo si todos los jugadores del partido son texto. **Un jugador registrado solo en una pareja** por torneo. Descubrir: filtro partidas/torneos/ligas; partidas del cuadro o de liga no listadas ni unibles manualmente como partidas sueltas. Detalle y tarjetas muestran organizador y `ciudad · lugar`. Lugar en formularios: nombre obligatorio o «Lugar por definir». Historial de perfil colorea victoria/derrota. Sincronización multi-dispositivo: Supabase Realtime (`058`) en `matches`, participantes, resultados, torneos y parejas; invalidación React Query en Descubrir, Mis partidas, historial y ficha/cuadro de torneo (sin polling 30 s en detalle). **Edición de parejas (may.–jun. 2026):** organizador o miembros de la pareja pueden editar nombre y plazas texto en inscripción; solo el organizador elimina parejas (`062`). Opcional **3º y 4º puesto** entre perdedores de semifinales (`064`). En la ficha de un partido del cuadro, enlace **🏆 Ir al torneo** al detalle del torneo.
- **Ligas (ago.–dic. 2026):** formato de liga con parejas mixtas (registradas + texto). Formatos: `single_round` / `double_round` (jornadas round-robin + clasificación), `open_elo` (retos entre parejas + ranking Elo de pareja) y `open_individual` (liga individual: ranking por jugador, parejas rotativas; mig. `128`–`130`). Indicador de puestos ganados/perdidos y gráfico de trayectoria semanal en todos los formatos (mig. `127`). Visibilidad pública/privada con contraseña (mismo patrón que partidas/torneos; grants). FAB «Organizar liga»; pantallas crear/editar/detalle con `StandingsTable`, `EloRanking`, `IndividualStandingsTable`, `LeagueTrajectoryChart`, retos y gestión de parejas/jugadores (`list_league_players`). Partidos de liga reutilizan `matches` (`league_id`); no aparecen como partidas sueltas en Descubrir (`087`). Finalización: round-robin al completar enfrentamientos; open Elo / individual al pasar `end_at` (cron cancela partidos abiertos tras gracia 24 h; `089`, `102`, `106`, `130`). Badges de puesto en liga de parejas (`094`–`095`; individual no cuenta). Admin puede leer privados sin contraseña (`101`).
- **Estadísticas de jugador (ago. 2026):** ELO global (default 1200), victorias/derrotas, rachas, forma, rivales, compañeros, sedes, H2H y podios de torneo/liga (`086` player_stats, `089`/`090`, `100`). Pantalla `profile/stats/[userId]` desde tarjeta de perfil; tab **Clasificación** (`leaderboard`) por global/ciudad. Logros (badges) con popup al desbloquear; showcase de hasta 3 en perfil (`094`–`099`). Recomputo async + refresh-on-read acotado (`103`–`104`, `106`).
- **Contacto nativo (ago. 2026):** desde perfil ajeno, con teléfono visible, abrir ficha «nuevo contacto» del SO (`expo-contacts`); en web se copia el número.
- **Perfil ajeno (may. 2026):** pantalla de solo lectura `/(tabs)/profile/[userId]` con nombre, ciudad, avatar (foto o iniciales) y teléfono (visible si el visitante comparte partida confirmada con ese usuario, o reglas equivalentes de `get_public_profile`). Historial de partidas del usuario mostrado limitado a las que el visitante puede leer; cada fila abre el detalle de la partida. Acceso desde el nombre/avatar de un participante registrado en la ficha de partida. RPCs `get_viewable_user_profile` y `list_user_viewable_matches` (migración `056`; `photo_url` en `063`).
- **Marcador en vivo (jul. 2026):** pantalla **Marcador** en partidas `in_progress` (y modo guest sin login); **solo horizontal** (bloqueo con `expo-screen-orientation`; requiere build nativo). Estado persistido **solo en el dispositivo**. Layout: contadores de puntos por pareja (toque +1; botones −1/+1/+5), rondas centrales GRANDE / PEQUEÑA / PARES / JUEGO (toque +2; flechas asignan puntos a pareja; ajuste −1/+1/+5), contador de juegos por pareja. A **40 puntos** suma 1 juego y resetea puntos y rondas; juego manual también resetea puntos. **Deshacer** último cambio (historial en sesión). Al llegar a los juegos para ganar: overlay **in-tree** (no `Modal` de RN, evita crash iOS `UIApplicationInvalidInterfaceOrientation` en landscape) con «{pareja} ganan la partida» y marcador numérico; «Registrar resultado» abre el modal de la ficha con juegos pre-rellenados (intent in-memory por si el remount de orientación pierde query params). Si se cancela el registro, el marcador local queda reiniciado. Sin sync multi-dispositivo hasta enviar resultado oficial. **Tutorial (jul. 2026):** al abrir el marcador se muestra siempre un onboarding de 5 pasos (envites centrales, flechas → pareja, negadas en contadores, deshacer, mensaje de suerte); se puede omitir; el marcador permanece usable bajo el tooltip.
- **Marcador sin registro (jun. 2026):** desde login, botón **Marcador** → formulario (nombres por defecto «Pareja A» / «Pareja B» + juegos) → mismo marcador horizontal que F12, **sin cuenta ni partida en servidor**. Al terminar, popup con ganador y vuelta al login.
- **Feedback y UX de cuenta (jun. 2026):** envío de feedback desde perfil (problema, sugerencia, otro) → tabla `user_feedback`; revisión en panel admin con filtro por categoría. Prompt in-app para valorar en App Store cada 3 días (solo móvil nativo); si no hay diálogo nativo (p. ej. TestFlight), fallback a URL de tienda o mensaje explicativo. Cerrar sesión con diálogo de confirmación. Panel admin: ✕ vuelve al perfil.
- **Marcador — Siguiente ronda (jun. 2026):** ~~obsoleto tras rediseño jul. 2026~~ sustituido por contadores de ronda manuales en marcador horizontal.
- **Partidas con enlace (jun. 2026):** en ficha de partida `visibility=link`, tarjeta con URL `jugamus://matches/{id}` y copiar al portapapeles; deep link redirige al detalle en tabs.
- **Perfil ajeno (jun. 2026):** avatar o iniciales en `profile/[userId]` (`photo_url` vía RPC `063`).
- **Torneos — parejas y 3º puesto (jun. 2026):** cualquier miembro de la pareja puede editarla en inscripción (`062`); eliminar sigue siendo solo organizador. Al editar, **no se pueden quitar** jugadores de texto (solo renombrar; `069`). Opción **3º y 4º puesto** al crear torneo: partido entre perdedores de semifinales (`064`); torneo no finaliza hasta cerrar final y dicho partido si aplica.
- **Partidas y torneos privados (jun. 2026):** visibilidad `private` con contraseña del organizador/creador. Aparecen en Descubrir (filtro Privadas). La contraseña **desbloquea la vista** (plantel/cuadro); unirse sigue con el flujo normal (partida) o parejas (torneo). Migraciones `066`–`068`.
- **Invitaciones WhatsApp HTTPS (jul. 2026):** compartir ficha de partida o torneo por WhatsApp con enlace `https://musapp-731e1.web.app/m|t/{id}` (Firebase Hosting + App/Universal Links). Cualquier usuario que pueda ver la ficha puede compartir; privadas piden contraseña al abrir; unirse requiere registro. Sin app → redirect a tienda. EAS: `EXPO_PUBLIC_INVITE_HOST`.
- **Sesión Auth (jul.–ago. 2026):** JWT/sesión local persistida se revalida con `getUser()` al arranque y al volver a primer plano; si el refresh falla (salvo error de red), logout local y aviso «Tu sesión ha caducado…». Timeout por background largo: **6 h** (`BACKGROUND_SESSION_TIMEOUT_MS` en `sessionBackground.ts`).
- **Torneos — auto-cancel sin cuadro (jul. 2026):** en `registration` pasado `start_at` sin `bracket_generated_at` → `cancelled` (+ notificación al organizador). Crear/editar: título/ciudad/lugar opcionales (defaults «Torneo» / «Ciudad por definir»). Aviso al guardar. Migraciones `070`/`071`.
- **Torneos — inscripción y cancelación (jul. 2026):** `entry_fee` en torneo (default 0); flag `entry_fee_paid` por pareja; el organizador puede **cancelar** un torneo (`cancel_tournament`, mig. `073`–`076`). Mis partidas lista torneos donde el usuario organiza o juega (partidas de cuadro solo si participa).
- **PostHog producto (jul./ago. 2026):** eventos `user_signed_up`, `match_created`, `match_joined`, `match_completed` (este último solo al pasar a `finished`, idempotente por `match_id`); `friend_request_sent`, `friend_request_accepted` (auto-aceptación), `match_invite_sent`, `match_invite_accepted` (v1.8). KPIs de panel deben usar estos eventos / `Application Opened`, no `$pageview`.
- **Torneos — cuadro interactivo (jul. 2026):** cada pareja en tarjeta propia; tap en pareja para registrar resultado y avanzar (modal rápido o ficha de partido). Etiquetas de ronda (cuartos, semifinal, final). Confirmación destructiva al organizar cuadro. Al cancelar torneo se cancelan **todos** los partidos del cuadro (`082`). Fix auto-cancel al poblar la final (`081`). Notificación «Validar resultado» solo si el resultado queda `pending_validation` (`083`).
- **Amigos e invitaciones a partidas (ago. 2026, v1.8):** solicitudes de amistad con mensaje opcional (máx. 200) desde perfil ajeno o búsqueda por nombre; cooldown tras rechazo reciente; lista de amigos/solicitudes en perfil propio. Invitar amigos a pareja/rival al crear o editar equipo (solo partida standalone `planned`/`in_progress` del creador); pendientes ocupan plaza; compartir vía modal en ficha tras crear. Mis Partidas: Invitaciones; ficha: banner Aceptar/Rechazar. Rechazar en partida iniciada/finalizada (o con resultado confirmado) cancela y voidea resultado; rivales invitados fuerzan `pending_validation`. Migraciones `108`–`116`.
- **Versión app (ago. 2026):** **1.8.1** (`app.json`, `package.json`). Incluye v1.8.0 (amigos/invites) y este hotfix: Turnstile al enviar login/registro/recuperación, política de contraseña (mayúscula, minúscula, dígito y símbolo), cambio de contraseña en perfil, mig. `118`/`119`.
- **Security hardening ligas/stats (ago. 2026, mig. `106`):** `process_league_lifecycle` solo vía pg_cron (REVOKE a PUBLIC/authenticated). `enqueue_player_stats_recompute` no ejecutable por clientes. `get_player_stats` recalcula ELO/agregados solo para el propio usuario o admin; el resto lee stats cacheadas (mitiga amplificación cross-user).
- **UI responsive (jul. 2026):** helpers `useResponsiveLayout` / `ScrollableModalBody` para escalado tipográfico y modales con scroll seguro en pantallas pequeñas.
- **Crear partida — UX (jul.–ago. 2026):** título, ciudad y lugar **opcionales** al crear (defaults: «Partida», «Ciudad por definir», «Lugar por definir» si vacíos). Sin toggle «Lugar por definir» en creación. Fecha/hora por defecto **+10 min** respecto a ahora. Botón ✕ cierra a **Mis partidas** (no `back` a Descubrir). Sin autofocus/teclado al abrir el formulario. Etiquetas de campo en negrita; sin asteriscos ni «(opcional)» en labels de crear/editar. **Empezar partida:** sin modal de confirmación (sí aviso si plantilla incompleta). Edición de partida conserva validación anterior. Aviso si plantilla incompleta (auto-cancel al llegar `start_at`). **Partida ya jugada (ago. 2026):** si `start_at` es anterior a ahora, el formulario muestra el marcador al final (casillas vacías; nombres de equipo derivados como en ficha); exige plantilla completa (nombres o amigos invitados); al crear registra resultado (directo o `pending_validation` si hay rivales invitados) y abre la partida. Orden de pareja/equipo en formularios y tarjetas: **integrantes primero, nombre después**. **Invitar amigos (v1.8):** selector de amigos como compañero/rival al crear; pestaña «Añadir amigo» en editar pareja.
- **Locales nativos (ago. 2026):** `locales/es.json` anida claves bajo `ios` (SDK 54+) para no generar `ExtraTranslation` en Android `lintVitalRelease`.
- **Apple Sign In (jun. 2026):** nombre de perfil legible con `fullName` de Apple y backfill para relay emails (`060`–`061`).
- **Plantilla y cron (may. 2026):** unirse solo en `planned`. Al llegar `start_at`, cron promueve a `in_progress` solo con roster completo (4 plazas); si no, `cancelled`. Partida con hora actual y plantilla llena queda `in_progress` al crear/unirse. Listas y fichas de partida/torneo se actualizan vía Realtime + refetch al foco.
- **Audiencia**: híbrida — partidas, torneos y ligas públicas y privadas con contraseña (aparecen en Descubrir; privadas desbloquean con password)
- **Alcance geográfico MVP**: España completa
- **Plataformas**: Android e iOS desde el primer lanzamiento
- **Idioma MVP**: Español. Preparado para i18n en fases posteriores.

---

## 2. Alcance y Fases de Desarrollo

El desarrollo se organiza en fases incrementales para que sea viable para un único desarrollador:

| Fase                       | Contenido                                | Descripción                                                                |
| -------------------------- | ---------------------------------------- | -------------------------------------------------------------------------- |
| **Fase 1 - Core**          | Auth, Perfil, Partidas, Descubrir        | Lo mínimo para que la app sea funcional                                    |
| **Fase 2 - Resultados**    | Notificaciones, Resultados, Reportes     | Ciclo de vida completo de una partida                                      |
| **Fase 3 - Admin**         | Panel admin, Analíticas, Disputas        | Herramientas de gestión y moderación                                       |
| **Fase 4 - Torneos**       | Cuadros, parejas, avance automático      | Organización de torneos eliminatorios                                      |
| **Fase 5 - Marcador**      | Marcador en vivo local                   | Conteo de puntos/juegos durante la partida (sin lógica en servidor)        |
| **Fase 6 - Ligas y stats** | Ligas, ELO, logros, clasificación global | Ligas round-robin / open Elo / individual, tendencia semanal, estadísticas y leaderboard (v1.7+) |

### Fuera del alcance total

- Chat interno
- Geolocalización GPS
- Modo offline
- Reputación y valoraciones entre usuarios (distinto de ELO/logros ya en producto)
- Integración con redes sociales (salvo invitación WhatsApp HTTPS ya en producto)
- Verificación de teléfono por SMS

---

## 3. Roles de Usuario

Solo dos roles en el MVP:

| Rol         | Capacidades                                                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`user`**  | Crear, editar y cancelar sus partidas; unirse y abandonar partidas; ver teléfonos de participantes de sus partidas; editar su perfil; configurar notificaciones; eliminar su cuenta; recibir notificaciones |
| **`admin`** | Todo lo anterior + gestionar reportes, revisar feedback de usuarios, bloquear/desactivar usuarios, eliminar partidas y resultados                                                                           |

- **Sin invitados**: registro obligatorio para cualquier acción
- Los privilegios de creador de partida se gestionan por el campo `creator_id` (no es un rol separado)
- El admin opera via Supabase Studio en Fase 1 y 2. El panel visual admin se desarrolla en Fase 3.

---

## 4. Funcionalidades

### F1 - Autenticación (Fase 1)

- Login con Google
- Login con Apple ID (obligatorio por requisitos de App Store)
- Login con email y contraseña (Turnstile al enviar; complejidad: mayúscula, minúscula, dígito y símbolo)
- Registro con aceptación de términos y política de privacidad
- Recuperación de contraseña para usuarios de email (pantalla `auth/update-password` tras el enlace; login con la nueva contraseña; Turnstile al enviar el email)
- Gestión de sesiones con JWT y refresh tokens (gestionado por Supabase Auth)
- Estado de sesión persistente entre cierres de la app
- Eliminación de cuenta (RGPD): borrado de identidad + anonimización del historial en partidas, ligas y torneos

### F2 - Perfil de usuario (Fase 1)

- Nombre a mostrar (obligatorio)
- Cambio de contraseña en edición de perfil (contraseña actual + nueva que cumple la política)
- Teléfono (obligatorio, validación formato E.164; en la app: selector de prefijo por país + validación genérica ITU-T, ej. `+34612345678` u otros países del listado)
- Localidad/pueblo (opcional, informativo)
- Foto de perfil (opcional, comprimida automáticamente a ≤ 500KB)
- Preferencias de notificación en pantalla de perfil:
  - **Todas** (`notify_push`): master que enciende/apaga todos los eventos
  - **Por evento:** unión; inicio / edición / cancelación de partida o torneo; resultado pendiente de validar; resultado pendiente de enviar; recordatorios 24 h y 2 h (selección independiente); solicitudes de amistad; invitaciones a partidas — columnas `notify_on_*` (migraciones `022`, `078`, `079`, `110`)
- **Amigos (v1.8):** sección desplegable en perfil propio (lista, solicitudes enviadas/recibidas, eliminar amigo); botón persona+plus en perfil ajeno para enviar solicitud con mensaje opcional (mig. `108` / `110`)
- Enlaces a términos y política de privacidad desde el perfil
- **Perfil de otro usuario (solo lectura):** nombre, ciudad, teléfono según permisos del servidor e historial de partidas visibles; navegación desde participantes registrados en detalle de partida
- **El teléfono solo es visible para participantes de la misma partida confirmada** (también en perfil ajeno vía RPC)
- **Guardar contacto (ago. 2026):** con teléfono visible, abrir ficha nativa de nuevo contacto (iOS/Android); en web copiar número
- Resumen de estadísticas / ELO y acceso a pantalla de stats (Fase 6); showcase de hasta 3 logros en perfil
- Opción de ocultar ubicación exacta a no participantes
- Eliminación de cuenta con confirmación modal (`DeleteAccountModal`)
- Envío de feedback (problemas, sugerencias) desde perfil; botón principal al estilo «Editar perfil»
- Cerrar sesión con confirmación (`SignOutModal`)
- Valoración en tienda: prompt periódico en móvil (cada 3 días) y acceso manual desde perfil

### F3 - Ubicaciones (Fase 1)

- Lista de municipios de España (fuente: INE, JSON estático, filtrado local)
- No requiere GPS ni permisos de ubicación
- Opción "lugar por definir" en el campo de lugar de la partida
- Posibilidad de ocultar ubicación exacta a no participantes

### F4 - Partidas (Fase 1 + 2)

**Crear partida (Fase 1)**

- Modalidad fija: 2vs2 (4 jugadores total, equipos A y B)
- Campos: título (opcional al crear; default «Partida»), descripción, fecha/hora (UTC internamente; default +10 min al crear), ciudad/pueblo (opcional al crear; default «Ciudad por definir»), lugar (opcional al crear; default «Lugar por definir»), duración en juegos (1-6), visibilidad (pública/privada con contraseña), notas opcionales

**Gestión (Fase 1)**

- Solo el creador puede editar, **empezar** (solo en `planned`) o cancelar una partida
- Cualquier usuario registrado puede unirse a una partida pública o con enlace si hay plaza
- Cualquier participante puede abandonar antes de que empiece
- Cambio de equipo permitido solo si la partida está en estado `planned` y hay hueco

**Estados de partida**

- `planned` → `in_progress` (automático al llegar `start_at` con plantilla completa, o **manual** por el creador con «Empezar partida»)
- `in_progress` → recordatorio a las 5h si sigue en curso (Fase 2)
- `in_progress` → `finished_no_result` a las 12h si no hay resultado registrado (Fase 2)
- `in_progress` → `finished` cuando hay `MatchResult` confirmado sin disputas (Fase 2)
- En Fase 1, los estados se actualizan manualmente o al registrar resultado

**Historial (Fase 1)**

- Cada usuario tiene acceso a su historial de partidas pasadas

**Amigos e invitaciones (v1.8)**

- Al crear o editar la pareja de una partida standalone (`planned`/`in_progress`, creador), se pueden invitar amigos confirmados a equipo A o B (capacidad acotada; pestaña «Añadir amigo» solo si aplica)
- Las invitaciones pendientes ocupan plaza de roster (la partida `planned` empieza a `start_at` aunque queden pendientes); al aceptar se revalida capacidad
- Mis Partidas muestra sección «Invitaciones»; la ficha muestra banner Aceptar/Rechazar y modal de compartir (WhatsApp/enlace)
- Rechazar (o cancelar) una invitación en partida `in_progress`/`finished`/`finished_no_result` (o con resultado confirmado) cancela la partida y voidea el resultado
- Rivales invitados (pendientes o aceptados) fuerzan resultado `pending_validation` (también en partidas pasadas)
- Solicitudes de amistad: mensaje ≤200; cooldown tras rechazo reciente; búsqueda por nombre (`111`); eliminar amigo cancela invitaciones pendientes entre el par (`114`)

### F5 - Descubrir y filtrar (Fase 1 + 6)

- Listado de partidas, torneos y ligas **públicas y privadas con contraseña** ordenado por fecha (filtro de visibilidad; las privadas aparecen en Descubrir y requieren contraseña para desbloquear la vista)
- Filtros: tipo (partidas / torneos / ligas), fecha, ciudad/pueblo, plazas libres, visibilidad, estado
- Búsqueda por texto en el campo título
- Paginación de 20 elementos por página
- Cache de respuestas con TanStack Query (5 minutos)
- Las partidas `visibility: link` no aparecen en el listado general
- Partidas pertenecientes a torneo o liga no se listan como partidas sueltas

### F6 - Comunicación (Fase 1)

- Sin chat interno
- El teléfono del participante solo es visible para los demás participantes de la misma partida confirmada
- La coordinación se delega a medios externos (WhatsApp, llamada)
- Opción de crear contacto nativo desde el teléfono visible (perfil ajeno)

### F7 - Notificaciones y resultados

**Notificaciones básicas (Fase 2)**

- Push cuando alguien se une a tu partida
- Push cuando la partida es editada o cancelada
- Push al ser expulsado o cuando alguien abandona
- Push de solicitud de amistad e invitación a partida (preferencias propias; v1.8 / mig. `110`)
- Preferencias granulares en cliente (push + evento); `enqueue_notification` y Edge Function `process-notifications` respetan `notify_push` y `notify_on_*`

**Notificaciones automáticas (Fase 2)**

- Recordatorio 24h y/o 2h antes de la partida (preferencias independientes)
- Aviso a las 5h si la partida sigue en curso sin resultado («resultado pendiente de enviar»)
- A las 12h sin resultado: estado → `finished_no_result` (con aviso)

**Resultados (Fase 2)**

- Cualquier participante puede introducir el resultado
- Al menos un integrante del equipo rival debe validarlo para confirmarlo
- Si hay disputa: estado `resultado en revisión` + reporte automático
- Cola de notificaciones robusta con reintentos (tabla `NotificationQueue`)

### F8 - Reportes y moderación

**Formulario de reporte (Fase 2)**

- Cualquier usuario registrado puede reportar: usuarios, partidas o resultados
- Motivo seleccionable de una lista + campo de comentario libre
- El reporte es anónimo para el usuario reportado

**Panel de gestión (Fase 3)**

- Interfaz de admin para ver y gestionar reportes abiertos
- Acciones: bloquear/desactivar usuario, eliminar partida/resultado
- Registro de auditoría de todas las acciones administrativas
- **Portada admin (may. 2026):** navegación a moderación de reportes, feedback de usuarios y analíticas detalladas; las métricas viven en la pantalla de analíticas, no en el dashboard.
- **Feedback admin (jun. 2026):** listado de `user_feedback` con filtro por categoría (`issue`, `feature`, `other`); solo lectura.

### F9 - Analítica y panel (Fase 1 + 3)

**Analytics de comportamiento (Fase 1)**

- **PostHog integrado desde el inicio (sin panel custom en la app)**; eventos de producto y funnels configurables en PostHog Cloud EU
- Captura eventos de usuario: registro, login, creación de partida, unirse, etc.

**Panel de métricas admin (Fase 3)**

- MAU (usuarios activos mensuales), partidas creadas, partidas con resultado
- % con disputa, tiempo medio hasta registrar resultado
- Gráficas: serie temporal semanal, barras por ciudad, distribución por estado
- Ranking de usuarios por número de partidas
- Acceso solo para administradores

### F10 - Ligas (Fase 6)

- Crear/editar/cancelar liga (organizador): título, ciudad/lugar, visibilidad, formato (`single_round` / `double_round` / `open_elo` / `open_individual`)
- Parejas mixtas (cuentas + texto); nombres de pareja derivados o personalizados
- Round-robin: generación de jornadas/fixtures; clasificación por puntos
- Open Elo: retos entre parejas; ranking Elo de pareja; fecha de fin **obligatoria** (cierra al pasar `end_at`)
- Liga individual (`open_individual`): formato fijo al crear; fecha de fin obligatoria; jugadores (`league_players`) que se apuntan solos o añade el organizador (invitados sin cuenta; nombres vía `list_league_players`); partidos 2 contra 2 registrados a mano (`league_match_players`); victoria/derrota puntúan a cada jugador del equipo (configurable, por defecto 3/1, 0–20, victoria ≥ derrota; congelado al salir de `registration`, mig. `130`); clasificación por puntos → media → partidos jugados → antigüedad, calculada al vuelo desde resultados confirmados (se reflejan correcciones y anulaciones); mínimo 4 jugadores para iniciar. Un no organizador solo registra partidos en los que juega y cada equipo debe incluir una cuenta, para que el rival valide el resultado (mig. `129`). No cuenta para badges de podio de parejas
- Tendencia y trayectoria (todos los formatos): indicador ▲/▼ de puestos entre las dos últimas semanas con actividad y gráfico semanal (lunes–domingo, Europe/Madrid, top 10 por defecto con el resto activable); historial calculado al vuelo, sin snapshots (RPC `list_league_result_timeline`, mig. `127`)
- Partidos de liga reutilizan `matches` con `league_id`; mismos flujos de resultado/marcador que partidas normales cuando aplica
- Privadas con contraseña + grants; admin puede leer sin contraseña
- Listado en Descubrir (filtro Ligas): ligas públicas y privadas con contraseña; la contraseña desbloquea la vista
- Lifecycle y recordatorios vía cron (`process_league_lifecycle`, mig. `102`/`106`/`130`): round-robin al completar enfrentamientos; open Elo / individual al pasar `end_at` (cancela partidos abiertos tras gracia 24 h)

### F11 - Estadísticas, logros y clasificación (Fase 6)

- Stats por jugador: ELO, W/L, rachas, forma, H2H, compañeros, rivales, sedes, podios torneo/liga
- Pantalla de estadísticas desde perfil propio o ajeno (`profile/stats/[userId]`)
- Tab **Clasificación** (`leaderboard`): ranking global y por ciudad
- Badges/logros con popup al desbloquear; showcase de hasta 3 en perfil
- Recomputo en cola + refresh-on-read solo para el propio usuario o admin

---

## 5. Stack Tecnológico e Infraestructura

### Frontend

| Tecnología      | Versión | Propósito                                        |
| --------------- | ------- | ------------------------------------------------ |
| React Native    | 0.73+   | Framework base para apps móviles                 |
| Expo            | SDK 51+ | Abstracción de iOS/Android, builds y publicación |
| Expo Router     | v3+     | Navegación basada en sistema de archivos         |
| TypeScript      | 5+      | Tipado estático                                  |
| Zustand         | última  | Estado global local (usuario autenticado, UI)    |
| TanStack Query  | v5      | Cache y sincronización de datos del servidor     |
| React Hook Form | v7      | Gestión de formularios y validaciones            |

### Backend

| Tecnología              | Propósito                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Supabase                | BaaS: base de datos, auth, storage, edge functions, realtime                                           |
| PostgreSQL              | Base de datos relacional (vía Supabase)                                                                |
| Supabase Auth           | Autenticación (Google, Apple, email) con JWT                                                           |
| Supabase Storage        | Fotos de perfil con transformaciones automáticas                                                       |
| Supabase Edge Functions | Lógica del servidor, cron jobs, disparador de notificaciones, eliminación de cuenta (`delete-account`) |
| `pg_cron`               | Jobs programados para transiciones automáticas de estado                                               |

### Servicios externos

| Servicio                | Propósito                                         | Tier gratuito |
| ----------------------- | ------------------------------------------------- | ------------- |
| Expo EAS Build          | Builds automatizados para iOS y Android           | Sí (limitado) |
| Expo EAS Submit         | Publicación automática en Google Play y App Store | Sí            |
| Expo Push Notifications | Servicio proxy para FCM (Android) y APNs (iOS)    | Sí            |
| Sentry                  | Crash reporting y performance monitoring          | Sí            |
| PostHog                 | Analytics de comportamiento de usuario            | Sí            |
| GitHub                  | Control de versiones + GitHub Actions para CI/CD  | Sí            |

### Lista de municipios

- Fuente: INE (Instituto Nacional de Estadística), España
- Formato: JSON estático incluido en el bundle de la app
- Filtrado: local, sin llamadas de red

---

## 6. Modelo de Datos

Todos los IDs son **UUID v4** (generados por Supabase).

### Fase 1 — Tablas activas

```sql
-- Extiende auth.users de Supabase (sincronizado via trigger)
CREATE TABLE profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  phone_e164  TEXT NOT NULL,              -- Formato: +34612345678
  city        TEXT,
  photo_url   TEXT,
  notify_push  BOOLEAN NOT NULL DEFAULT TRUE,
  -- Migración 022 (may. 2026):
  notify_on_join BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_match_start BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_match_edit BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_match_cancel BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_result BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_reminder_24h BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_reminder_2h BOOLEAN NOT NULL DEFAULT TRUE,
  notify_on_reminder_in_progress BOOLEAN NOT NULL DEFAULT TRUE,
  push_token   TEXT,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE matches (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title                 TEXT NOT NULL,
  description           TEXT,
  start_at              TIMESTAMPTZ NOT NULL,
  city                  TEXT NOT NULL,
  place_text            TEXT,
  place_defined         BOOLEAN NOT NULL DEFAULT TRUE,
  location_privacy      TEXT NOT NULL DEFAULT 'public_city_only'
                          CHECK (location_privacy IN ('public_city_only', 'participants_only')),
  duration_target_games INT NOT NULL CHECK (duration_target_games BETWEEN 1 AND 6),
  visibility            TEXT NOT NULL DEFAULT 'public'
                          CHECK (visibility IN ('public', 'link')),
  creator_id            UUID NOT NULL REFERENCES profiles(id),
  status                TEXT NOT NULL DEFAULT 'planned'
                          CHECK (status IN ('planned', 'in_progress', 'finished', 'finished_no_result')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE match_participants (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id   UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id),
  team       TEXT NOT NULL CHECK (team IN ('A', 'B')),
  state      TEXT NOT NULL DEFAULT 'confirmed' CHECK (state IN ('confirmed', 'left')),
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at    TIMESTAMPTZ,
  UNIQUE (match_id, user_id)  -- Un usuario solo puede estar una vez por partida
);

-- Constraint: máximo 2 confirmados por equipo (gestionado via trigger o check)
```

### Fase 2 — Tablas añadidas

```sql
CREATE TABLE match_results (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id            UUID NOT NULL REFERENCES matches(id),
  team_a_games        INT NOT NULL,
  team_b_games        INT NOT NULL,
  submitted_by_team   TEXT NOT NULL CHECK (submitted_by_team IN ('A', 'B')),
  submitted_by_user_id UUID NOT NULL REFERENCES profiles(id),
  submitted_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status              TEXT NOT NULL DEFAULT 'pending_validation'
                        CHECK (status IN ('pending_validation', 'confirmed', 'disputed', 'void'))
);

CREATE TABLE result_confirmations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_result_id  UUID NOT NULL REFERENCES match_results(id),
  user_id          UUID NOT NULL REFERENCES profiles(id),
  team             TEXT NOT NULL CHECK (team IN ('A', 'B')),
  decision         TEXT NOT NULL CHECK (decision IN ('approve', 'dispute')),
  comment          TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reports (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type  TEXT NOT NULL CHECK (target_type IN ('user', 'match', 'result')),
  target_id    UUID NOT NULL,
  reason       TEXT NOT NULL,
  notes        TEXT,
  reporter_id  UUID NOT NULL REFERENCES profiles(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  action_taken TEXT,
  resolved_at  TIMESTAMPTZ,
  resolved_by  UUID REFERENCES profiles(id)
);

CREATE TABLE notification_queue (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES profiles(id),
  type           TEXT NOT NULL,
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  payload_json   JSONB,
  scheduled_for  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts       INT NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'sent', 'failed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at        TIMESTAMPTZ
);

CREATE TABLE match_state_transitions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id      UUID NOT NULL REFERENCES matches(id),
  from_status   TEXT NOT NULL,
  to_status     TEXT NOT NULL,
  triggered_by  TEXT NOT NULL CHECK (triggered_by IN ('user', 'system')),
  user_id       UUID REFERENCES profiles(id),
  reason        TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Fase 3 — Tablas añadidas

```sql
CREATE TABLE audit_logs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES profiles(id),
  action       TEXT NOT NULL,
  target_type  TEXT NOT NULL,
  target_id    UUID,
  ip_address   TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata_json JSONB
);
```

### Índices de rendimiento

```sql
-- Búsquedas principales de partidas
CREATE INDEX idx_matches_search ON matches (city, start_at, status);
CREATE INDEX idx_matches_user_history ON matches (creator_id, created_at DESC);

-- Participantes
CREATE INDEX idx_participants_match_team ON match_participants (match_id, team, state);
CREATE INDEX idx_participants_user ON match_participants (user_id, joined_at DESC);

-- Administración (Fase 3)
CREATE INDEX idx_reports_status ON reports (status, created_at DESC);
CREATE INDEX idx_audit_logs_search ON audit_logs (target_type, target_id, created_at DESC);

-- Notificaciones (Fase 2)
CREATE INDEX idx_notifications_pending ON notification_queue (status, scheduled_for)
  WHERE status = 'pending';
```

---

## 7. Arquitectura de la Aplicación

### Estructura de carpetas

```
src/
├── app/                    # Rutas con Expo Router (basado en sistema de archivos)
│   ├── (auth)/             # Pantallas sin autenticar
│   │   ├── login.tsx
│   │   ├── register.tsx
│   │   └── forgot-password.tsx
│   ├── auth/               # Deep links OAuth / recovery
│   │   ├── callback.tsx
│   │   └── update-password.tsx
│   ├── (tabs)/             # Navegación con tabs (requiere autenticación)
│   │   ├── matches/        # Listado, detalle y creación de partidas
│   │   │   ├── index.tsx   # Listado y filtros
│   │   │   ├── [id].tsx    # Detalle de partida
│   │   │   └── create.tsx  # Formulario de creación
│   │   └── profile/        # Perfil (notificaciones, legal, historial)
│   │       ├── index.tsx
│   │       └── edit.tsx
│   └── admin/              # Panel admin (Fase 3, acceso restringido)
├── components/             # Componentes UI reutilizables
│   ├── ui/                 # Primitivos: Button, Input, Card, Badge
│   └── matches/            # MatchCard, ParticipantList, TeamSlot
├── lib/                    # Configuración de servicios externos
│   ├── supabase.ts         # Cliente Supabase + tipos generados
│   └── sentry.ts           # Configuración Sentry
├── hooks/                  # Custom hooks
│   ├── useAuth.ts          # Estado de autenticación
│   ├── useMatches.ts       # Queries de partidas (TanStack Query)
│   ├── useProfile.ts       # Query y mutations de perfil
│   └── useNotifications.ts # Registro de push notifications
├── services/               # Lógica de negocio (llamadas a Supabase)
│   ├── matches.service.ts
│   ├── profiles.service.ts
│   └── results.service.ts  # Fase 2
├── types/                  # Tipos TypeScript
│   └── database.types.ts   # Generado por Supabase (preferente vía MCP)
├── utils/                  # Helpers
│   ├── formatters.ts       # Fechas, teléfonos
│   ├── validators.ts       # Validación E.164, etc.
│   └── municipalities.ts   # Lista de municipios del INE
├── constants/              # Enums y configuración
└── assets/                 # Imágenes, iconos, fuentes
```

### Gestión de estado

| Herramienta         | Para qué                                      | Ejemplo de uso                             |
| ------------------- | --------------------------------------------- | ------------------------------------------ |
| **Zustand**         | Estado global local (sesión, preferencias UI) | `useAuthStore()` — quién está logueado     |
| **TanStack Query**  | Cache y sincronización de datos del servidor  | `useMatches()` — listado con cache de 5min |
| **React Hook Form** | Estado y validación de formularios            | Formulario de creación de partida          |

### Flujo de datos

```
Pantalla (Expo Router)
    ↓ acción usuario
Custom Hook (useMatches, useAuth...)
    ↓ query / mutation
TanStack Query (cache, loading, error states)
    ↓ llamada al servidor
Service (matches.service.ts)
    ↓ SDK de Supabase
Supabase (PostgreSQL + Auth + Storage)
```

---

## 8. Requisitos No Funcionales

### Performance

- Arranque en frío < 2 segundos en dispositivo de gama media
- Scroll fluido a 60 fps en listados con virtualización
- Respuestas de API p95 < 500ms en operaciones principales
- Paginación de 20 elementos en todos los listados
- Cache del lado cliente con TanStack Query (5 minutos por defecto)

### Disponibilidad

- 99.5% uptime en MVP (ofrecido por Supabase en tier Pro)
- Backups automáticos diarios de base de datos (incluidos en Supabase)
- Migraciones versionadas con Supabase (preferente vía MCP; CLI opcional)

### Seguridad

- OAuth2/OIDC para Google y Apple; PKCE explícito en cliente (`flowType: 'pkce'`)
- Contraseñas con Argon2 (gestionado por Supabase Auth)
- TLS extremo a extremo
- JWT con expiración corta + refresh tokens
- Rate limiting por IP y usuario (Supabase + Edge Functions)
- **Cloudflare Turnstile** en login, registro y recuperación de contraseña (site key en el cliente; secret en Auth)
- Protección CSRF/XSS/SSRF, validación exhaustiva de inputs
- Row Level Security (RLS) de PostgreSQL para aislar datos por usuario
- **Hardening (may. 2026, migraciones 038–047):**
  - Trigger anti-escalada: usuarios no pueden auto-modificar `role` ni `status` en `profiles`
  - `match_results`: sin INSERT directo vía RLS; solo RPCs validadas (`submit_match_result`, etc.)
  - REVOKE de RPCs internas (`enqueue_notification`, `advance_tournament_round`, etc.)
  - PII: `phone_e164` y `push_token` ocultos en SELECT directo; RPCs `get_own_profile`, `get_public_profile`, `get_profile_with_phone`
  - Vista `profiles_public`; whitelist de `photo_url` al bucket `avatars`
  - `process-notifications`: autenticación por header `X-Cron-Secret` (no JWT público)
  - Cron: URL y secreto en `private.runtime_config` (047)
  - Explore: `list_public_matches` enmascara `place_text` si `location_privacy = participants_only`
  - Torneos: no asignar `player_*_user_id` de terceros en parejas
  - Join a partidas: solo `planned`, visibilidad `public`/`link`, máx. 4 confirmados
  - Sentry: `sendDefaultPii: false`, replay reducido, filtrado de headers sensibles
  - OAuth release: solo scheme `jugamus://` (Expo Go schemes solo en `__DEV__`)
- **Hardening ligas/stats (ago. 2026, migración `106`):**
  - `process_league_lifecycle` / `process_tournament_lifecycle`: REVOKE PUBLIC + authenticated; ejecución vía cron `match-state-transitions`
  - `enqueue_player_stats_recompute`: REVOKE PUBLIC (solo triggers/cron internos)
  - `get_player_stats`: refresh-on-read (ELO + agregados) solo si `p_user_id = auth.uid()` o `auth_is_admin()`; resto lee cache

### Privacidad (RGPD)

- Consentimiento explícito en el registro
- Derecho de supresión: borrado de cuenta (auth + perfil + avatar + reportes personales). El historial agregado de partidas, **ligas y torneos** **se anonimiza** (perfil sentinel «Usuario eliminado» / texto «Usuario eliminado»), no se destruye, para no perjudicar a otros jugadores (mig. `105`).
- Minimización de datos: teléfono visible solo para participantes de la misma partida
- Política de privacidad y términos visibles en la app (registro y perfil)
- DPA agreements con servicios externos (Supabase, PostHog, Sentry)

### Observabilidad

- Crash reporting: Sentry (errores automáticos + performance)
- Analytics: PostHog (comportamiento de usuario)
- Alertas: errores 5xx, latencia alta, caídas de servicio
- Health checks: Edge Functions críticas cada 5 minutos (Fase 2)

### Accesibilidad

- Dynamic Type (texto adaptable al tamaño del sistema)
- Labels accesibles para lectores de pantalla (VoiceOver / TalkBack)
- Contraste de color mínimo WCAG 2.1 AA

### Internacionalización

- Idioma MVP: Español
- Arquitectura preparada para i18n (cadenas externalizadas)

### Distribución

- Google Play y App Store desde el primer lanzamiento
- Gestión de builds con Expo EAS Build
- Publicación automática con Expo EAS Submit

---

## 9. Criterios de Aceptación

### Fase 1 — Core

**Autenticación**

- CA_AUTH1: Un usuario puede registrarse con email/contraseña y recibe email de confirmación
- CA_AUTH2: Un usuario puede autenticarse con Google
- CA_AUTH3: Un usuario puede autenticarse con Apple ID
- CA_AUTH4: Un usuario puede recuperar su contraseña por email, fijar una nueva en `auth/update-password` e iniciar sesión después
- CA_AUTH4b: Login, registro y «olvidé contraseña» piden Turnstile al pulsar enviar (no al abrir la pantalla; no aplica a Google/Apple)
- CA_AUTH4c: El registro y el cambio de contraseña rechazan secretos sin mayúscula, minúscula, dígito y símbolo
- CA_AUTH4d: En Editar perfil, cambiar la contraseña exige la actual y no cierra la sesión
- CA_AUTH5: La sesión persiste entre cierres de la app (refresh token); tras ≥6 h en segundo plano, al volver a primer plano se cierra la sesión con aviso
- CA_AUTH6: Un usuario con `status: suspended` no puede iniciar sesión
- CA_AUTH7: Un usuario puede eliminar su cuenta; se borra la identidad y se anonimiza su huella en partidas, ligas y torneos (perfil sentinel «Usuario eliminado»)

**Perfil**

- CA_PROF1: El teléfono se valida en formato E.164 antes de guardar
- CA_PROF2: La foto de perfil se redimensiona automáticamente a ≤ 500KB al subir
- CA_PROF3: El teléfono solo aparece visible para participantes de la misma partida confirmada
- CA_PROF4: Las preferencias de notificación (canal y por evento, incl. amistad e invitaciones a partida) se editan desde el perfil y persisten en `profiles`
- CA_PROF8: Un usuario puede enviar, aceptar, rechazar o cancelar solicitudes de amistad y eliminar un amigo confirmado
- CA_PROF9: Solo amigos confirmados pueden recibir invitaciones a partidas standalone (pareja o rival)

**Partidas**

- CA_MATCH1: Solo el creador puede editar, empezar (en `planned`) o cancelar una partida
- CA_MATCH2: No es posible superar 2 jugadores confirmados por equipo (A o B)
- CA_MATCH3: Una partida cancelada no admite nuevas inscripciones
- CA_MATCH4: Las partidas `visibility: link` no aparecen en el listado general
- CA_MATCH5: El historial muestra todas las partidas pasadas del usuario autenticado
- CA_MATCH6: El listado implementa paginación de 20 elementos

**Performance**

- CA_PERF1: Arranque en frío < 2 segundos en dispositivo de gama media
- CA_PERF2: Scroll en listados sin lags visibles (60 fps)
- CA_PERF3: Respuestas de API p95 < 500ms en operaciones principales
- CA_PERF4: TanStack Query cachea respuestas de API durante 5 minutos

### Fase 2 — Resultados y notificaciones

**Notificaciones**

- CA_NOTIF1: El creador recibe push cuando alguien se une a su partida
- CA_NOTIF2: Los participantes reciben push si la partida es editada o cancelada
- CA_NOTIF3: Recordatorio automático 24h y 2h antes de la partida
- CA_NOTIF4: El usuario puede desactivar notificaciones push desde el perfil
- CA_NOTIF5: El usuario puede desactivar tipos concretos de notificación por evento desde el perfil

**Resultados**

- CA_RES1: Cualquier participante puede introducir el resultado de su partida
- CA_RES2: Al menos un integrante del equipo rival debe validar el resultado para confirmarlo
- CA_RES3: Si hay disputa, el estado cambia a `resultado en revisión` y se genera reporte automático
- CA_RES4: Un resultado puede introducirse manualmente incluso si la partida está en `finished_no_result`

### Fase 3 — Admin y analíticas

**Moderación**

- CA_MOD1: Los errores se reportan automáticamente a Sentry
- CA_MOD2: El panel admin muestra reportes abiertos con filtros por tipo y estado
- CA_MOD3: El admin puede bloquear un usuario y todos sus accesos quedan revocados inmediatamente

**Monitorización**

- CA_MON1: Los health checks verifican servicios críticos cada 5 minutos
- CA_MON2: Las métricas de performance se capturan en cliente (Sentry) y servidor (Supabase logs)

### Fase 4 — Torneos (ampliación may. 2026)

**Parejas e inscripción**

- CA_TOUR1: El organizador puede editar una pareja (nombre opcional, jugadores en texto) mientras el torneo está en inscripción y no se ha generado el cuadro
- CA_TOUR2: El organizador puede eliminar una pareja en las mismas condiciones; las plazas con cuenta registrada no son editables en texto
- CA_TOUR3: Tras generar el cuadro o fuera de inscripción, no se ofrecen acciones de edición/eliminación de parejas

**Navegación**

- CA_TOUR4: En el detalle de un partido perteneciente a un torneo, un enlace **🏆 Ir al torneo** lleva al detalle de ese torneo

**Perfil ajeno**

- CA_PROF5: Un usuario autenticado puede abrir el perfil de otro jugador registrado desde la ficha de partida
- CA_PROF6: El perfil ajeno muestra historial de partidas filtrado por lo que el visitante puede leer; al pulsar una fila se abre el detalle de la partida
- CA_PROF7: Sin permiso de visibilidad, el perfil ajeno no expone datos (pantalla de error o vacía)

### Fase 6 — Ligas y estadísticas (ago. 2026)

**Ligas**

- CA_LEAGUE1: El organizador puede crear una liga en formato round-robin (ida o ida/vuelta), open Elo o individual
- CA_LEAGUE2: En round-robin se generan fixtures y la clasificación refleja resultados confirmados
- CA_LEAGUE3: En open Elo las parejas pueden retarse y el ranking Elo de pareja se actualiza tras resultados; la liga exige `end_at` y cierra al pasarlo
- CA_LEAGUE4: Las ligas privadas requieren contraseña para desbloquear la vista (salvo admin)
- CA_LEAGUE5: Las partidas de liga no aparecen como partidas sueltas en Descubrir
- CA_LEAGUE6: En liga individual, el ranking por jugador se calcula al vuelo desde resultados confirmados; un no organizador solo registra partidos en los que juega y cada equipo incluye una cuenta
- CA_LEAGUE7: En todos los formatos se muestran indicador de puestos ▲/▼ y gráfico de trayectoria semanal

**Estadísticas y clasificación**

- CA_STATS1: Un usuario autenticado puede ver sus estadísticas (ELO, W/L, forma) y las de otro jugador según permisos de perfil
- CA_STATS2: El leaderboard muestra ranking global y por ciudad
- CA_STATS3: Al desbloquear un logro se muestra popup; el usuario puede fijar hasta 3 en showcase de perfil
- CA_STATS4: `get_player_stats` solo recalcula en lectura para el propio usuario o admin; el resto lee cache

**Contacto**

- CA_CONTACT1: Con teléfono visible en perfil ajeno, en iOS/Android se puede abrir la ficha nativa de nuevo contacto; en web se puede copiar el número al portapapeles

---

## 10. Funcionalidades Pospuestas

Las siguientes funcionalidades están **fuera del MVP** y serán evaluadas para versiones futuras:

| Funcionalidad                           | Motivo del aplazamiento                                                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ligas y clasificaciones                 | ~~Pospuesta~~ **Implementado (v1.7+ / Fase 6):** round-robin, open Elo, individual, tendencia semanal, stats, badges y leaderboard (mig. `086`+, `127`–`130`)                                                              |
| Chat interno                            | Requiere moderación constante; se delega en WhatsApp                                                                                                                                                                      |
| Geolocalización GPS exacta              | Sacrifica privacidad sin aportar valor suficiente en el MVP                                                                                                                                                               |
| Autenticación con Apple ID              | ~~Pospuesta~~ **Movida al MVP** (obligatorio para App Store)                                                                                                                                                              |
| Soporte multilenguaje completo (i18n)   | No prioritario hasta tener masa crítica de usuarios                                                                                                                                                                       |
| Notificaciones personalizadas avanzadas | ~~Fase 3~~ **Implementado:** toggles por canal y evento en perfil (incl. amistad e invitaciones a partida, mig. `110`); `enqueue_notification` / `process-notifications` respetan `notify_on_*` (mig. `077`–`079`, `110`) |
| Sistema de reputación y valoraciones    | Necesita masa crítica de usuarios para ser útil                                                                                                                                                                           |
| Integración con redes sociales          | No crítico para el MVP                                                                                                                                                                                                    |
| Modo offline/sincronización             | Alta complejidad de sincronización; conexión asumida                                                                                                                                                                      |
| Verificación de teléfono por SMS        | Añade coste (Twilio ~0.05€/SMS) y complejidad; valorar en v2                                                                                                                                                              |
| Compartir en otras redes (no WhatsApp)  | WhatsApp HTTPS invites en producto (jul. 2026); otras redes fuera de alcance                                                                                                                                              |

---

## 11. Metodología de Desarrollo

### Herramientas

| Área                 | Herramienta                                             |
| -------------------- | ------------------------------------------------------- |
| Control de versiones | Git + GitHub                                            |
| Gestión de tareas    | `TASKS.md` en el repositorio (actualizado cada sesión)  |
| CI/CD                | GitHub Actions + Expo EAS Build + EAS Submit            |
| Linting y formato    | ESLint + Prettier                                       |
| Commits              | Conventional Commits (`feat(scope): descripción`)       |
| Quality gates        | Husky (pre-commit: lint + Prettier + Jest related)      |
| Testing              | Jest (services, hooks, utils, lib) + TDD hacia adelante |
| Migraciones DB       | Supabase (preferente vía MCP; CLI opcional)             |

### GitFlow (estructura de ramas)

Se utilizará **GitFlow** como estrategia de branching:

- **Ramas permanentes**
  - **`main`**: rama de producción. Cada release se etiqueta (ej. `v0.1.0`).
  - **`develop`**: integración continua de lo que entrará en el próximo release.

- **Ramas temporales**
  - **`feature/<nombre>`**: nace desde `develop`, se mergea a `develop`.
  - **`release/<version>`**: nace desde `develop`, se mergea a `main` y luego se mergea de vuelta a `develop`.
  - **`hotfix/<version-o-bug>`**: nace desde `main`, se mergea a `main` y luego a `develop`.

Reglas operativas:

- No se desarrolla directamente sobre `main`.
- Todo desarrollo va a `feature/*` desde `develop`.
- El código en `main` siempre debe ser desplegable/publicable.

### Estrategia de testing

Alcance unitario (characterization + TDD):

- **`src/utils` / `src/lib`**: validaciones, formatters, auth helpers, invites, marcador local
- **`src/services`**: reglas de negocio y RPCs con cliente Supabase mockeado
- **`src/hooks`**: query keys, `enabled`, mutaciones e invalidación de cache (React Testing Library `renderHook`)

Proceso:

1. Código existente: tests de caracterización que fijan el comportamiento actual.
2. Features / bugfixes nuevos: **TDD estricto** (rojo → verde → refactor). Ver `docs/testing.md`.

CI (`quality.yml` / `npm run test:ci`): umbrales globales ≥ 60% líneas/statements/functions (branches ≥ 50%) sobre `src/{utils,lib,services,hooks}` (con exclusiones documentadas de wiring nativo/SDK).

No se escriben tests de pantallas/componentes UI en esta fase (salvo helpers puros). Sin pgTAP / Edge Function unit tests todavía.

### Conventional Commits

Formato: `tipo(scope): descripción en imperativo`

Tipos: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`

Ejemplos:

```
feat(matches): add join match functionality
fix(auth): handle Google token expiry on cold start
chore(deps): update Expo SDK to 52
docs(readme): add local setup instructions
```

### Flujo de trabajo por sesión

1. Revisar y actualizar `TASKS.md`
2. Seleccionar tarea del backlog de la fase actual
3. Implementar con commits atómicos (Conventional Commits)
4. Pasar quality gates (Husky)
5. Al finalizar la sesión: actualizar `TASKS.md` con progreso y reorganizar pendientes
