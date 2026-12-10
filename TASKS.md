# Tareas - jugaMUS

> Actualizado: 13/08/2026 (hotfix v1.8.1 cerrado: operación Turnstile lista)
> Metodología: Kanban personal. Actualizar al inicio y al final de cada sesión de trabajo.

---

## Estado del proyecto

| Fase                   | Estado     | Descripción                                                                      |
| ---------------------- | ---------- | -------------------------------------------------------------------------------- |
| Fase 1 - Core          | Completada | Auth, Perfil, Partidas, Descubrir                                                |
| Fase 2 - Resultados    | Completada | Notificaciones, Resultados, Reportes                                             |
| Fase 3 - Admin         | Completada | Panel admin, Analíticas, Disputas                                                |
| Fase 4 - Torneos       | Completada | Cuadros, parejas, explore, UX móvil                                              |
| Fase 5 - Marcador      | Completada | Marcador en vivo local + enlace a resultado; guest sin login en rama             |
| Fase 6 - Ligas y stats | Completada | Ligas round-robin/Elo, stats, badges, leaderboard, contacto nativo; v1.7.0       |
| UI — Ultra Limpio      | Completada | Rediseño visual                                                                  |
| UX — Cuenta            | Completada | Feedback, valoración App Store, confirmación cerrar sesión                       |
| UX — Jul. 2026         | Completada | Marcador, recovery, WhatsApp invites, sesión caducada, PostHog funnels, v1.2.1   |
| UX — Tutorial marcador | Completada | Tutorial onboarding del marcador; compactación rondas; v1.3.0                    |
| Hotfix marcador        | Completada | Orientación, game-over, registro resultado, crear partida UX; v1.3.4             |
| Hotfix torneos/prefs   | Completada | Inscripción, cancelar torneo, Mis partidas, prefs notif., UI responsive; v1.3.5  |
| Release minor          | Completada | Review follow-ups + npm audit shim; v1.4.0                                       |
| Hotfix cuadro torneos  | Completada | Cuadro por parejas, lifecycle BD, marcador responsive; v1.4.5                    |
| Minor partidas pasadas | Completada | Crear partida con resultado si `start_at` pasado; orden parejas; locales; v1.5.0 |
| Release 1.7            | Completada | Contactos, stats/ELO/badges, ligas, CI permissions, deps; v1.7.0                 |
| Hotfix tests TDD       | Completada | Characterization tests + coverage gates + docs; v1.7.1                           |
| Release 1.8            | Completada | Amigos, invitaciones a partidas, prefs notif. friend/invite; v1.8.0              |
| Hotfix auth/Turnstile  | Completada | CAPTCHA Turnstile, política de contraseña, cambio en perfil; ops lista; v1.8.1   |

---

## Fase 1 — Core

### Setup inicial del proyecto

- [x] Inicializar proyecto Expo con TypeScript: `npx create-expo-app musapp --template blank-typescript`
- [x] Configurar Expo Router
- [x] Configurar ESLint + Prettier
- [x] Configurar Husky + pre-commit hooks (lint + type-check)
- [x] Crear repositorio en GitHub y primer commit
  - Nota: repo `Japegomez/musApp` creado y ramas GitFlow base (`main`, `develop`) configuradas y protegidas en GitHub.
- [x] Configurar GitHub Actions básico (lint + type-check en cada PR)
  - Nota: workflow `ci.yml` creado (lint + type-check). Checks verdes validados en PRs / `quality.yml`.

### Setup Supabase

- [x] Crear proyecto en Supabase (vía MCP)
  - Proyecto: `musApp`, ref `gnseokumiqtdtdzyrldk`, región `eu-west-1`.
- [x] Crear tabla `profiles` con migración versionada
- [x] Crear tabla `matches` con migración versionada
- [x] Crear tabla `match_participants` con migración versionada
- [x] Configurar Row Level Security (RLS) en las tres tablas
- [x] Crear trigger para sincronizar `auth.users` → `profiles`
- [x] Crear índices de rendimiento (idx*matches_search, idx_matches_user_history, idx_participants*\*)
- [x] Generar tipos TypeScript (vía MCP)
  - SQL versionado también en `supabase/migrations/` (reproducible), incl. `005` (revokes RPC en triggers + endurecimiento `search_path`).
  - `.env.local` en cada máquina (no versionado); clave `anon` gestionada en el equipo.

### F1 - Autenticación

- [x] Instalar y configurar SDK de Supabase en la app
  - Cliente en `src/lib/supabase.ts` + `EXPO_PUBLIC_*` en `.env.local` / `.env.example`.
  - `useAuthStore` / `useAuth` cableados a `supabase.auth` (`initializeAuth`, `onAuthStateChange`).
  - Migraciones `006`/`007` en repo: RLS sin recursión en `match_participants` + backfill `profiles` desde `auth.users` (evitar 500 tras login).
- [x] Pantalla de login con email/contraseña
  - Mensajes claros si Supabase devuelve 429 (rate limit por IP en plan gratuito).
  - Cloudflare Turnstile al pulsar **Entrar** (no al abrir la pantalla). Site key `EXPO_PUBLIC_TURNSTILE_SITE_KEY`; secret solo en Supabase Auth → Bot and Abuse Protection.
- [x] Pantalla de registro con aceptación de términos y política de privacidad
  - Textos estáticos en `src/app/(auth)/terms.tsx` y `privacy.tsx` con disclaimer jurídico; **revisión legal pendiente** antes de release.
  - Confirmación por email configurada según entorno (desactivada en dev; producción según política del proyecto).
  - Contraseña: mínimo 8 + mayúscula + minúscula + dígito + símbolo (`AUTH_PASSWORD_HINT`; alineado con Auth dashboard).
  - Turnstile al pulsar **Registrarme**.
- [x] Pantalla de recuperación de contraseña
  - Email → redirect `jugamus://auth/update-password` (`getPasswordResetRedirectUrl`).
  - Pantalla `src/app/auth/update-password.tsx`: nueva contraseña, errores inline (web; `Alert` no fiable), ✕ → login, éxito → CTA «Ir al login».
  - Tras guardar: `updateUser` + `signOut`; gate `passwordRecoveryPending` se limpia en login normal (evita redirigir otra vez a update-password).
  - Recovery **no** pide contraseña actual (sesión de recovery en GoTrue).
  - Supabase Redirect URLs: añadir `jugamus://auth/update-password` (además de `auth/callback`).
  - Turnstile al pulsar **Enviar enlace**.
- [x] Login con Google (OAuth via Supabase)
  - Requiere MANUAL-1 y MANUAL-2 del plan (Google Cloud + Supabase provider).
  - Redirects típicos: `exp://**` (Expo Go), `jugamus://auth/callback`, y en web el `http://localhost:PUERTO/` del `expo start --web`.
- [x] Login con Apple ID (OAuth via Supabase)
  - iOS: `signInWithIdToken` + `expo-apple-authentication`. Web: OAuth Supabase.
  - Apple Developer: App ID `com.javiwacho.musapp` (Sign In with Apple + Push), Services ID `com.javiwacho.musapp.signin` (web/OAuth futuro).
  - Supabase: provider Apple activo **solo iOS nativo** (`Client IDs`: `com.javiwacho.musapp`; sin JWT/secret OAuth).
- [x] Persistencia de sesión entre cierres de la app
  - `persistSession: true`; `src/lib/authStorage.ts` (web: `localStorage`, nativo: AsyncStorage compatible Expo Go).
- [x] Redirección automática: usuarios autenticados → pantalla principal, no autenticados → login
  - Guardia en `src/app/_layout.tsx` tras `initialized`.
  - Tabs: rutas `matches/index`, `profile/index`, etc. en `(tabs)/_layout.tsx` (Expo Router web).
- [x] Hook `useAuth.ts` con Zustand para estado global de sesión
- [x] Cerrar sesión desde pantalla de perfil
- [x] Confirmación modal al cerrar sesión (`SignOutModal`: Confirmar / Cancelar)
- [x] Flujo de eliminación de cuenta (derecho de supresión RGPD)
  - Edge Function `delete-account` (desplegada en remoto) + RPC `delete_user_account_data` (migraciones `023`–`025`, `105`).
  - CORS: allowlist producción + loopback `localhost`/`127.0.0.1` (cualquier puerto) para Expo web local.
  - Anonimización: partidas, **ligas y torneos** se conservan; creador/participante/parejas/retos/grants pasan al sentinel **Usuario eliminado** o texto «Usuario eliminado» (`00000000-0000-4000-8000-000000000001`).
  - UI: `DeleteAccountModal` + botón en perfil; `deleteAccount()` en `useAuth`.
  - PR #21 mergeado en `develop`; fix FKs ligas/torneos mig. `105` (ago. 2026).

### F2 - Perfil de usuario

- [x] Pantalla de perfil (vista propia)
- [x] Pantalla de edición de perfil
  - Cambio de contraseña con contraseña actual (`updateUser` + `current_password`; la sesión se mantiene).
- [x] Campo de teléfono con validación E.164 (selector de país + número; validación genérica `+` y 7–15 dígitos)
- [x] Subida de foto de perfil a Supabase Storage (compresión ≤ 500 KB; bucket `avatars` migración `008`; subida sin `Blob.arrayBuffer` en iOS/Hermes)
- [x] Preferencias de notificación (push; sin email, migración `057`)
- [x] Preferencias granulares de notificación en pantalla de perfil (canal + por evento)
  - Migración `022` (+ `078`/`079`): eventos de partida/torneo separados; recordatorios 24 h / 2 h / pendiente de enviar; master «Todas».
  - `enqueue_notification` + `process-notifications` respetan `notify_on_*` (`077`–`079`, aplicadas en remoto).
  - Toggles editables en `profile/index.tsx` (grupos **Canal** y **Por evento**); guardado inmediato. Sin pantalla `settings` separada.
  - Enlaces a Términos y Política de privacidad en sección **Legal** del perfil (debajo del historial).
  - PR #19 mergeado en `develop`.
- [x] Lógica de visibilidad del teléfono: solo visible para participantes de la misma partida
  - RPC `get_profile_with_phone` usada en detalle de partida (pantalla `[id].tsx`).

### F3 - Ubicaciones

- [x] Integrar JSON estático de municipios del INE
  - `npm run sync:municipalities` → `src/data/municipalities.json` (~8k municipios; fuente por defecto CSV codeforspain alineado INE).
- [x] Componente de selector de municipio con búsqueda local
  - `MunicipalityPicker` en edición de perfil; **pendiente**: mismo selector en formulario de creación/edición de partida (F4).
- [x] Campo "lugar por definir" en formulario de partida

### F4 - Partidas (Core)

- [x] Pantalla de creación de partida (formulario completo)
  - [x] Título, descripción
  - [x] Fecha y hora (selector nativo)
  - [x] Selector de ciudad/pueblo (municipios INE)
  - [x] Lugar (texto libre o "por definir")
  - [x] Duración en juegos (1-6, selector)
  - [x] Visibilidad (pública / con enlace)
  - [x] Notas opcionales
- [x] Pantalla de detalle de partida
  - [x] Información completa de la partida
  - [x] Lista de participantes por equipo (A y B)
  - [x] Botón "Unirse" (si hay plaza y no eres participante)
  - [x] Botón "Abandonar" (si eres participante y partida en estado `planned`)
  - [x] Confirmación de abandonar con `LeaveMatchModal` (web); re-unión tras abandonar actualiza fila existente (sin error 23505).
  - [x] Botones "Editar", "Empezar" y "Cancelar" (solo para el creador en `planned`; cancelar también en `in_progress`)
  - [x] **Empezar partida** (creador, `planned`): `start_at` = ahora y estado → `in_progress` (`startMatch` en cliente)
  - [x] Cancelar partida también en `in_progress` (creador); confirmación con `CancelMatchModal` (web)
  - [x] Teléfonos visibles solo si eres participante confirmado
  - [x] Jugadores por nombre (texto) en crear/editar; nombres de equipo editables; creador como jugador 1 equipo A al crear.
  - [x] Plazas libres / cron / explore cuentan jugadores de texto (`016` + `freeTeamSlots` en cliente).
  - [x] Edición de plantilla: no permite más jugadores de texto de los que caben si hay cuentas registradas en el equipo.
  - [x] Marcador directo por creador en partidas sin otros registrados (`record_match_result_direct`); botón solo con partida `in_progress` (`017`).
  - [x] FAB «Nueva partida» en pantalla Mis partidas (como Descubrir).
  - [x] Nombres de equipo por defecto desde plantilla (`matchTeamNames`: `Jugador1 - Jugador2`; orden alineado con lista de integrantes).
  - [x] Crear partida: hora de inicio por defecto +10 min al abrir formulario; reset al entrar en pantalla
  - [x] Promoción a `in_progress` al crear/unirse si `start_at <= now` y plantilla completa (4 plazas).
  - [x] Cron/plantilla (`050`/`051`): join solo en `planned`; sin roster completo al llegar la hora → `cancelled`; explore filtra `start_at >= now`.
  - [x] Detalle partida: refetch al foco (`useMatch` + `useFocusEffect`) — etiqueta de estado coherente con Mis partidas en móvil.
- [x] Pantalla de edición de partida (mismo formulario que creación)
- [x] Lógica de unirse a partida con selección de equipo
- [x] Constraint: máximo 2 confirmados por equipo
- [x] Historial de partidas del usuario (sección en pantalla de perfil)
- [x] **Perfil de otro usuario** (`/(tabs)/profile/[userId]`): nombre, ciudad, teléfono (si comparten partida confirmada) e historial navegable a detalle de partida
- [x] Acceso al perfil ajeno desde la tarjeta de participante registrado en detalle de partida
- [x] RPCs `get_viewable_user_profile` y `list_user_viewable_matches` (migración `056`); componente compartido `MatchHistoryList` (PR #57)
- [x] Avatar en perfil ajeno (`AvatarCircle` compartido; `photo_url` en RPC migración `063`)

### F5 - Descubrir y filtrar

- [x] Pantalla principal con listado de partidas públicas
- [x] Ordenación por fecha (próximas primero)
- [x] Filtros: ciudad/pueblo, fecha, plazas libres, estado
- [x] Búsqueda por texto (campo título)
- [x] Paginación de 20 elementos (infinite scroll o botón "cargar más")
- [x] Cache con TanStack Query (5 minutos)
- [x] Estado vacío (sin partidas que coincidan con filtros)
  - Nota: aplicar migración `009_list_public_matches` en Supabase (RPC `list_public_matches`); ya versionada en `supabase/migrations/`.

### Servicios externos (Fase 1)

- [x] Instalar y configurar Sentry (crash reporting básico)
  - `src/lib/sentry.ts`, plugin en `app.json` (UE `de.sentry.io`), `Sentry.wrap` en `_layout.tsx`; botón de prueba en perfil solo `__DEV__`.
- [x] Instalar y configurar PostHog (analytics básico)
  - `src/lib/posthog.ts` + `PostHogProvider` en layout; host EU; cliente desactivado si falta API key.
  - Eventos de producto (jul. 2026): `user_signed_up`, `match_created`, `match_joined`, `match_completed` (`src/lib/analytics.ts`); `identify`/`reset`; `match_completed` idempotente por partida.
- [x] Configurar Expo EAS Build (primer build de prueba en Android)
  - Perfil `production` en Android; FCM vía `google-services.json` (gitignored). CI/EAS: variable de entorno de tipo **file** `GOOGLE_SERVICES_JSON` en entorno `production` (`app.config.js` + `eas env:create`).
- [x] Icono de app y splash screen (baraja española minimalista)
  - Assets unificados en `assets/` (`icon`, `adaptive-icon`, `splash-icon`, `favicon`); fondo de marca `#1a5f4a` en `app.json`.
  - PR #20 mergeado en `develop`.
- [x] Configurar Expo EAS Build para iOS
  - Primer build `production` iOS + `--auto-submit` a App Store Connect (TestFlight). `eas.json`: `ascAppId` `6775626292`, `appleTeamId`, `ios.autoIncrement`.
  - `app.json`: `ITSAppUsesNonExemptEncryption: false` (export compliance).

---

## Fase 2 — Resultados y Notificaciones

### Migraciones de base de datos

- [x] Crear tabla `match_results`
- [x] Crear tabla `result_confirmations`
- [x] Crear tabla `reports`
- [x] Crear tabla `notification_queue`
- [x] Crear tabla `match_state_transitions`
- [x] Añadir índices correspondientes (idx_notifications_pending)
  - Migraciones `010` y `011` aplicadas en Supabase. También incluye `idx_reports_status`, `idx_results_match`, `idx_state_transitions_match`. RLS habilitada en todas las tablas nuevas.
  - Migraciones `012` / `018` (triggers de confirmación de resultado + notificación al enviar resultado): **aplicadas en remoto** (18/05); incluyen backfill de filas aprobadas sin actualizar estado. `useCancelMatch` invalida cache de resultado al cancelar.

### F6 - Notificaciones

- [x] Configurar Expo Push Notifications (registro de tokens)
  - `expo-notifications` + `expo-device` instalados. Plugin añadido a `app.json`.
- [x] Guardar token de push en `profiles`
  - `useNotifications` hook guarda el token via `supabase.from('profiles').update({ push_token })`. Hook cableado en `_layout.tsx`.
- [x] Supabase Edge Function: disparar notificación al unirse alguien a tu partida
  - Trigger `trg_notify_participant_join` (migration 011) escribe en `notification_queue`. Edge Function `process-notifications` envía al Expo Push API.
- [x] Supabase Edge Function: disparar notificación al editar o cancelar partida
  - Trigger `trg_notify_match_change` (migration 011) escribe en `notification_queue` para todos los participantes confirmados.
- [x] Configurar `pg_cron` para transiciones automáticas de estado
  - [x] `planned` → `in_progress` al llegar `start_at`
  - [x] Recordatorio a las 5h si sigue `in_progress`
  - [x] `in_progress` → `finished_no_result` a las 12h si no hay resultado
  - Función `process_match_state_transitions()` + job `match-state-transitions` (cada minuto).
- [x] Recordatorio automático 24h antes de la partida
- [x] Recordatorio automático 2h antes de la partida
  - Reminders deduplicados por `(user_id, type, match_id)` en `notification_queue`.
- [x] Gestión de reintentos en `NotificationQueue` (max 3 intentos)
  - Edge Function incrementa `attempts`; marca `failed` al alcanzar `max_attempts`. Limpia `push_token` si Expo devuelve `DeviceNotRegistered`.

#### Credenciales push (manual — builds nativos)

Las notificaciones push **no** funcionan en Expo Go; hace falta un build con credenciales en EAS.

- [x] **Android (FCM):** Firebase para `com.javiwacho.musapp`; `google-services.json` local (gitignored). En EAS: `eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment production --visibility secret` (obligatorio para builds en la nube / CI).
- [x] **Sentry source maps (EAS):** `SENTRY_AUTH_TOKEN` en entorno EAS `production` (subida de source maps en Gradle). Documentado en `.env.example` / TASKS.
- [x] **Sentry en runtime (app):** opcional `EXPO_PUBLIC_SENTRY_DSN` en EAS `production` para reportar crashes en dashboard (sin DSN, `enabled: false` en `sentry.ts`).
- [x] **iOS (APNs):** Push Notifications key (`.p8`) en Apple Developer
  - Key creada en portal Apple (may. 2026). EAS suele haberla subido en el primer build iOS.
  - QA push en TestFlight / dispositivo cubierto en builds de producción.
- [x] **Build de prueba (Android):** build `production` Android con credenciales FCM.
  - Validación push end-to-end en dispositivo físico (Android e iOS) cubierta con builds EAS / tiendas.

### F7 - Resultados

- [x] Pantalla/modal de introducción de resultado
- [x] Lógica de validación por equipo rival
- [x] Pantalla/modal de confirmación o disputa de resultado
  - Aprobación con `ApproveResultModal` (misma idea que disputa: evita `Alert` vacío en Expo Web).
  - Trigger `fn_process_result_confirmation` reparado en remoto (`018`); al aprobar pasa resultado a `confirmed` y partida a `finished`.
- [x] Estado `resultado en revisión` cuando hay disputa
- [x] Reporte automático generado al abrir una disputa

### F8 - Reportes (formulario)

- [x] Pantalla/modal de reporte (usuario, partida o resultado)
- [x] Lista de motivos predefinidos + comentario libre
- [x] Guardar reporte como anónimo para el reportado

### CI/CD Fase 2

- [x] Configurar EAS Submit para publicación automática en Google Play
  - Workflow `.github/workflows/eas.yml`: push a `main` → `eas build` → `eas submit` Android. Secrets GitHub: `EXPO_TOKEN`, `GOOGLE_PLAY_SERVICE_KEY_JSON` (clave JSON de **cuenta de servicio** en Google Cloud: `type`, `private_key`, `client_email` — **no** `google-services.json` de Firebase). Variables EAS `production`: `GOOGLE_SERVICES_JSON`, `SENTRY_AUTH_TOKEN`.
  - PRs mergeados en `develop`: slug EAS `musapp`, `appVersionSource: remote`, `app.config.js` + `GOOGLE_SERVICES_JSON`, validación JSON Play submit, `npm ci` antes de `eas submit`.
- [x] **Variables EAS `production` obligatorias para el bundle:** `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (sin ellas la app en release queda en pantalla en blanco), **`EXPO_PUBLIC_TURNSTILE_SITE_KEY`** (CAPTCHA Auth activo; secret en Supabase). Opcional: `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_API_KEY`.
  - Confirmar con `eas env:list --environment production`; **nuevo build** tras añadirlas.
- [x] Configurar EAS Submit para publicación automática en App Store
  - PR #59 mergeado en `develop`: jobs `build-ios` + `submit-ios`; submit iOS vía ASC API key en EAS (`EXPO_TOKEN`).
  - Release en `main` validado (PR #86); tags en `https://github.com/Japegomez/jugaMUS/tags`.
- [x] Pipeline completo: lint → type-check → tests → EAS Build → EAS Submit
  - Workflow reutilizable `.github/workflows/quality.yml` (job `Quality`: `expo-doctor`, lint, `tsc`, `jest --ci` + cobertura). Escaneo de secretos en workflow aparte (ver hardening). `ci.yml` en PRs/`develop`; `eas.yml` en `main` encadena quality → release-tag → build Android/iOS → submit Play + TestFlight.

### CI/CD hardening (checklist Nana — jun. 2026)

- [x] **Cobertura Jest con umbral ≥60% líneas** — `coverageThreshold` en `jest.config.js` sobre `src/{utils,lib,services,hooks}`; artefacto `coverage/` en `quality.yml`.
- [x] **Auditoría de dependencias** — `npm audit --audit-level=high` en `quality.yml`; `.github/dependabot.yml` (npm + github-actions, semanal).
- [x] **Quality gate unificado** — workflow `quality.yml` (job `Quality`): `expo-doctor` + lint + type-check + tests + cobertura + `npm audit`.
- [x] **Secretos: gitleaks local + TruffleHog en CI (nov. 2026)** — CLI gitleaks en pre-commit Husky (`gitleaks protect --verbose --redact --staged`); workflow `.github/workflows/secret-scan.yml` con TruffleHog (`--results=verified,unknown`) en push/PR a `develop` y `main`. Quitado `gitleaks-action` de `quality.yml` (no duplicar herramientas en el mismo job). Pendiente opcional: marcar el check **TruffleHog** como obligatorio en protección de ramas / ruleset de `main`.
- [x] **GitHub Actions Node 24** — `checkout`/`setup-node` v6, `upload-artifact` v7.
- [x] **Dependabot Expo-safe** — ignora majors + patch/minor del stack Expo/RN; grupos prod/dev + security; PRs a `develop`; cooldown; assignee `Japegomez`; `exclude-paths: vendor/**`.
- [x] **Fix deps Expo SDK 54 en `main`** — `async-storage` 2.2.0, `expo-splash-screen` ~31.0.13 (PR #85/#86).
- [x] **Tags de release en `main`** — job `release-tag` en `eas.yml`: `v{app.json version}-{YYYYMMDD.HHmm}` UTC antes de EAS build. Visibles en GitHub → Tags.
- [x] **GitHub Advanced Security** — Dependabot security updates + secret scanning push protection enabled.
- [x] **`SECURITY.md`** — política de reporte privado (GitHub Advisories + `japenago@gmail.com`).
- [x] **Ruleset `status check`** — activo solo en **`main`** (check `quality / Quality`, sin force-push, vía PR). **No** en `develop`: permite push directo desde Cursor / local.
- [ ] **Upgrade Expo SDK** — cuando toque subir de SDK: `npx expo upgrade`, changelog del SDK, `npx expo-doctor`, QA builds nativos / EAS. Dependabot no propone estos bumps.

---

## Fase 3 — Admin y Analíticas

### Migraciones de base de datos

- [x] Crear tabla `audit_logs`
  - Migración `019_audit_logs_admin_rls.sql`: tabla, `auth_is_admin()`, RLS admin en `reports`, `profiles`, `matches`, `match_results`.
- [x] Añadir índices de auditoría
  - Índices en `audit_logs` (`admin_id`, `created_at`) en `019`.
- [x] RPCs de analíticas admin
  - Migración `020_admin_analytics_rpcs.sql`: `admin_get_analytics`, `admin_get_matches_by_week`, `admin_get_matches_by_city`, `admin_get_user_ranking`.
- [x] RLS lectura de objetivos reportados (admin)
  - Migración `021_admin_select_targets_rls.sql` (aplicada en remoto vía MCP).

### F9 - Panel de moderación

- [x] Pantalla de lista de reportes abiertos (solo admin)
  - Ruta `/(admin)/reports`; guardia de rol en `(admin)/_layout.tsx`.
- [x] Filtros por tipo de reporte y estado
- [x] Acciones: resolver reporte, bloquear usuario, eliminar partida/resultado
  - Confirmaciones con `AdminConfirmModal` (compatible web; sin `Alert.alert`).
  - Contexto del objetivo reportado (usuario, partida, resultado) en la tarjeta.
- [x] Registro automático en `audit_logs` de cada acción admin
  - `admin.service.ts` → `writeAuditLog` en cada mutación.

### F10 - Panel de analíticas

- [x] Pantalla de métricas para admin:
  - [x] MAU (usuarios activos mensuales — participantes en partida confirmada, últimos 30 días)
  - [x] Partidas creadas (total y por semana)
  - [x] % partidas con resultado confirmado
  - [x] % con disputa
  - Dashboard admin (`/(admin)/index`) solo enlaces a moderación y analíticas; **sin** resumen de métricas en portada.
- [x] Gráficas: serie temporal semanal de partidas
- [x] Gráficas: barras por ciudad/pueblo (top 10)
- [x] Ranking de usuarios por número de partidas
  - Ruta `/(admin)/analytics`; `react-native-chart-kit` + `react-native-svg`.

### Observabilidad avanzada

- [x] Health checks cada 5 minutos para Edge Functions críticas
  - Workflow `.github/workflows/sentry-health.yml` + check-in Sentry Cron Monitor (`process-notifications`).
- [x] Alertas en Sentry para errores 5xx y latencia alta
  - Configuradas en proyecto Sentry (workflow + reglas de alerta).
- [x] Dashboard de performance en Sentry
  - Cliente: `tracesSampleRate`, `profilesSampleRate`, auto-tracing en `src/lib/sentry.ts`.
  - Secret `SENTRY_AUTH_TOKEN` configurado en GitHub Actions / EAS según documentación.

---

## Fase 4 — Torneos

### Migraciones de base de datos

- [x] Tablas `tournaments`, `tournament_pairs`; columnas `tournament_*` en `matches` (migración `026`)
- [x] RPCs: `add_tournament_pair`, `join_tournament_pair`, `generate_tournament_bracket`, `advance_tournament_round`, `list_tournament_bracket`, `record_tournament_match_result_as_referee`
- [x] Aplicar migración `026` en Supabase remoto
- [x] Migraciones `027`–`037` en repo y remoto: RLS matches, RPC `create_tournament`, UX cuadro (bye, avance parcial, cierre final), explore sin partidas de torneo, stats sin bye, títulos de ronda, una pareja por jugador registrado

### F11 - Torneos (UI + flujo)

- [x] FAB speed-dial: crear partida / organizar torneo
- [x] Wizard crear torneo (paso 1 parámetros, paso 2 parejas); reset del wizard al abandonar la pantalla
- [x] Detalle torneo: pestañas Cuadro (`BracketCanvas` SVG) y Partidos pendientes
- [x] Añadir pareja (mixta texto/registrado); unirse a pareja con hueco libre (botón **Unirme** dentro de la tarjeta)
- [x] Un jugador registrado solo puede estar en **una pareja** por torneo (validación RPC + UI)
- [x] Organizar cuadro (organizador): eliminación directa, byes, partidos `in_progress` con hora actual
- [x] Avance automático de ronda al confirmar resultado; propagación bye; relleno parcial del cuadro
- [x] Cierre del torneo al terminar/cancelar la final
- [x] Árbitro: registrar resultado en partidos solo-texto; auto-confirmación si rival es solo texto
- [x] Badge de torneo en ficha de partida del cuadro; sin unirse/abandonar manual en partidas de torneo
- [x] Descubrir: filtro Todo / Partidas / Torneos; torneos en inscripción; partidas del cuadro excluidas
- [x] Mis partidas: torneos del usuario junto a partidas activas
- [x] Detalle y tarjetas: organizador, ciudad + lugar; títulos de ronda (Cuartos, Semifinal…)
- [x] Historial perfil: victoria/derrota con fondo verde/rojo; partidas bye excluidas de historial y stats admin
- [x] Crear/editar partida y torneo: lugar obligatorio o casilla «Lugar por definir»
- [x] Sincronización multi-dispositivo: Supabase Realtime + invalidación de listas (Descubrir, Mis partidas, historial, ficha/cuadro torneo); migración `058`; hook `useExploreListsRealtimeSync`
- [x] Test unitario `buildBracketLayout`
- [x] **Editar y eliminar parejas** en detalle del torneo (organizador, inscripción abierta, sin cuadro): modal `EditPairModal`; RPCs `update_tournament_pair` / `remove_tournament_pair` (migración `055`, PR #56)
- [x] **Editar pareja por miembro** (jugador A/B puede editar su pareja en inscripción; eliminar solo organizador; migración `062`)
- [x] **3º y 4º puesto** opcional al crear torneo: partido entre perdedores de semifinales (migración `064`; switch en wizard; bloque bajo el cuadro)
- [x] Enlace **🏆 Ir al torneo** en ficha de partida del cuadro (chip con estilo previo, tamaño ampliado)
- [x] **Partidas privadas con contraseña** (migración `066`): visibilidad `private`, listado en Descubrir, contraseña para ver ficha y unirse por botón habitual (`068` grants)
- [x] **Torneos privados con contraseña** (migración `067`): mismo flujo que partidas; filtro de visibilidad en Descubrir para torneos
- [x] **Edición de parejas:** no se pueden quitar miembros de texto al editar; solo renombrar (migración `069`, UI `EditPairModal` / `EditMatchTeamModal`)

### F11 - Pendiente / opcional

- [x] Supabase Realtime en partidas y torneos (sync instantáneo entre dispositivos; sustituye polling 30 s en detalle torneo)

---

## Fase 5 — Marcador en vivo (may. 2026)

> Rama de trabajo: `feature/scoreboard` (desde `develop`).

### F12 - Marcador local durante la partida

- [x] Constantes de mus (`MUS_POINTS_PER_GAME`, `MUS_ROUNDS`, etiquetas) en `src/constants/index.ts`
- [x] Persistencia cross-platform (`src/lib/scoreboardStorage.ts`: AsyncStorage / `localStorage`)
- [x] Hook `useLiveScoreboard`: puntos, juegos, contadores de ronda (GRANDE, PEQUEÑA, PARES, JUEGO), historial deshacer, fin de partida
- [x] Componente horizontal `ScoreboardBoard`; bloqueo landscape con `expo-screen-orientation` (`useOrientationLock`)
- [x] Pantalla `/(tabs)/matches/scoreboard/[id]`: marcador solo horizontal; cerrar (✕ abajo izquierda) y deshacer (icono `arrow-undo` abajo derecha)
- [x] A 40 puntos suma 1 juego y resetea puntos/rondas; juego manual también resetea puntos
- [x] Detalle partida: botones «Marcador» y «Registrar resultado» (partida `in_progress`)
- [x] Prefill del modal de resultado desde marcador (`?openResult=1` + juegos; `MatchScorePicker` con valores bloqueados)
- [x] Reset del marcador local tras registrar resultado correctamente
- [x] Commit + PR `feature/scoreboard` → `develop` (revisor/asignado Japegomez)
- [x] QA en Android / iOS / web con build nativo (orientación landscape requiere rebuild; no Expo Go)

### F13 - Marcador sin registro (guest)

> Rama de trabajo: `feature/scoreboard_without_login` (desde `develop`).

- [x] Botón **Marcador** en login (destacado) + texto orientativo (sesión vs cuenta sin registro)
- [x] Formulario rápido: nombres pareja A/B (por defecto «Pareja A» / «Pareja B») + juegos a ganar (1–6) en `/(auth)/guest-scoreboard`; título de pantalla «Marcador»
- [x] Marcador reutilizando `useLiveScoreboard` y `ScoreboardBoard` (`/(auth)/guest-scoreboard/play`)
- [x] Popup fin de partida con ganador y «Volver al inicio» → login; estado local con `GUEST_SCOREBOARD_STORAGE_ID`
- [x] Commit + PR `feature/scoreboard_without_login` → `develop` — flujo guest ya en `develop`; rama histórica
- [x] QA manual: flujo login → guest → partida → victoria → login (Android / iOS / web; landscape nativo)

---

## UX — Marcador horizontal y crear partida (sesión 05/07)

- [x] Marcador horizontal: contadores de pareja (toque +1, botones −1/+1/+5), rondas centrales (toque +2, flechas asignan puntos), juegos manuales
- [x] Deshacer último cambio (historial en memoria)
- [x] `expo-screen-orientation`: landscape en marcador; portrait global en resto de app (`app.json` `orientation: default`)
- [x] Crear partida: título opcional (default «Partida»), ciudad opcional («Ciudad por definir»), lugar opcional (sin toggle «Lugar por definir»)
- [x] Crear partida: fecha/hora por defecto +10 min; botón ✕ para cerrar pantalla
- [x] `formatCityAndPlace`: ciudad vacía muestra «Ciudad por definir»
- [x] Detalle partida: botón **Empezar partida** (creador, `planned`) junto a Editar y Cancelar
- [x] QA: crear partida con campos vacíos; empezar partida manual; marcador horizontal en build nativo

### Ajustes marcador (v1.1.1)

- [x] Eliminada la función de **reiniciar marcador** (botón, modal `ResetScoreboardModal` y `reset` de `useLiveScoreboard`)
- [x] Botones reubicados a esquinas inferiores: cerrar (✕) abajo izquierda, deshacer (`arrow-undo`) abajo derecha
- [x] Rondas centrales repartidas de arriba a abajo (más espacio entre ellas)
- [x] Contadores de puntos rectangulares (más altos que anchos) y nombre de pareja mayor con separación superior
- [x] Contador de juegos más grande; orden de botones idéntico en ambas parejas (−1 izquierda, +1/+5 derecha)
- [x] `useOrientationLock`: restauración de portrait diferida y cancelable → giro vertical→horizontal fluido y sin parpadeo al abrir el marcador
- [x] Versión app → **1.1.1** (`app.json`, `package.json`)

### Auth recovery + release (v1.1.2)

- [x] Flujo completo recovery → `auth/update-password` → éxito → login (PR #112)
- [x] CORS `delete-account` para localhost / Expo web
- [x] `expo` → `~54.0.36` (`expo-doctor`)
- [x] Versión app → **1.1.2** (`app.json`, `package.json`); PR #113 → `main`

### WhatsApp HTTPS invites + release (v1.2.0)

- [x] Enlaces HTTPS `musapp-731e1.web.app/m|t/{id}` + Firebase Hosting (AASA / assetlinks)
- [x] Botón «Compartir por WhatsApp» en ficha de partida y torneo (tras unlock si privada)
- [x] Deep links `/m`, `/t`, `tournaments/[id]` + return-to tras login
- [x] App Links / Universal Links en `app.config.js`; EAS `EXPO_PUBLIC_INVITE_HOST`
- [x] `npm audit --audit-level=high` OK (override `brace-expansion@5`)
- [x] Versión app → **1.2.0** (`app.json`, `package.json`); PR #116 → `develop`, PR #117 → `main`

### Sesión, torneos, analytics y hotfix (v1.2.1) — 23/07/2026

- [x] Sesión caducada tras días sin abrir: `validateAuthSession` + `ensureSessionValid`; logout automático y mensaje en login; harden HMR
- [x] Timeout al volver de segundo plano: **6 h** (`BACKGROUND_SESSION_TIMEOUT_MS`; antes 10 min)
- [x] Torneos: auto-cancel en `start_at` sin cuadro organizado (migraciones `070`/`071`); título/ciudad/lugar opcionales; aviso al guardar; «Organizar cuadro» deshabilitado con menos de 2 parejas completas
- [x] Partidas: aviso post-crear si plantilla incompleta (auto-cancel al `start_at`)
- [x] PostHog: eventos funnels 1–2 + idempotencia `match_completed` + tests
- [x] Versión app → **1.2.1**; `npm audit` high OK (override `postcss` 8.5.22)
- [x] PRs: #118 / #119 creados `develop` → `main` (merge fuera de este checklist)
- [x] Push local pendiente (`fix(deps): postcss` + review analytics + docs) a `origin/develop`
- [x] Invite hosting publicado: AASA + assetlinks en `https://musapp-731e1.web.app/.well-known/*`
- [x] App config: `associatedDomains` + Android intentFilters en `app.config.js`; EAS `EXPO_PUBLIC_INVITE_HOST`
- [x] Ops invites (manual): en Apple Developer → Identifiers → App ID `com.javiwacho.musapp` → activar **Associated Domains** (si no lo está)
- [x] Ops invites (manual): nuevo build nativo EAS iOS + Android con v1.2.1+ y verificar Universal/App Links en dispositivo

### Tutorial marcador + release (v1.3.0) — 23/07/2026

> Rama de trabajo: `feature/scoreboard-tutorial` (desde `develop`).

- [x] Tutorial onboarding al abrir el marcador (partida y guest): 5 pasos (envites, flechas, negadas, deshacer, suerte)
- [x] Tooltip responsive (izquierda/arriba, abajo, centro); Omitir verde; avanzar/retroceder; ✕ en último paso
- [x] Resaltado sin desplazar layout (borde transparente reservado); marcador usable durante el tutorial
- [x] Pantalla a edge-to-edge (sin margen safe-area verde); botones cerrar/deshacer con padding
- [x] Rondas centrales ligeramente más compactas
- [x] Versión app → **1.3.0** (`app.json`, `package.json`)
- [x] Commit + PR `feature/scoreboard-tutorial` → `develop` (revisor/asignado Japegomez)

### Hotfix marcador (v1.3.1) — 24/07/2026

- [x] Coordinador de orientación: un solo giro al abrir el marcador (sin H→V→H)
- [x] Ocultar barra de estado del sistema en el marcador (Android: evita cortar la última ronda)
- [x] Versión app → **1.3.1** (`app.json`, `package.json`); push directo a `develop`

### Hotfix marcador (v1.3.2) — 24/07/2026

- [x] Botones: cerrar arriba-izquierda, deshacer abajo-izquierda
- [x] Versión app → **1.3.2** (`app.json`, `package.json`)

### Hotfix partidas / auth (v1.3.3) — 24/07/2026

- [x] Orientación: vuelve a portrait al salir del marcador (focus/blur)
- [x] Creador puede editar ambos equipos; slots vacíos editables; copy plantilla incompleta
- [x] Navegación: cerrar ficha/editar/marcador → Mis partidas (no Descubrir)
- [x] Avatar Google → bucket `avatars`; OAuth redirect/apikey
- [x] Versión app → **1.3.3** (`app.json`, `package.json`); push a `develop`

### Hotfix marcador / crear partida (v1.3.4) — 24/07/2026

- [x] Empezar partida sin modal de confirmación (aviso de plantilla incompleta se mantiene)
- [x] Fin de partida en marcador: overlay in-tree (no `Modal` RN) para evitar crash iOS de orientación
- [x] Copy fin de partida: «ganan la partida» + solo marcador numérico; texto confirmar sin «del scoreboard»
- [x] Al ir a registrar resultado (o cancelar el modal), el marcador local se reinicia; intent in-memory abre el modal tras remount por orientación
- [x] Crear partida: ✕ → Mis partidas; sin autofocus/teclado al abrir; labels en negrita; sin «*» en fecha ni «(opcional)» en etiquetas
- [x] Versión app → **1.3.4** (`app.json`, `package.json`); push a `develop`

### Hotfix torneos / notificaciones / UI (v1.3.5) — 25/07/2026

- [x] Torneos: `entry_fee`, `entry_fee_paid` por pareja, cancelar torneo (mig. `073`–`076`)
- [x] Mis partidas: lista torneos (organizar o jugar); partidas de cuadro solo si el usuario participa
- [x] Notificaciones: respetar prefs en servidor; split inicio/edición/cancelación; chips 24 h / 2 h; «resultado pendiente de enviar»
- [x] UI: `useResponsiveLayout`, `ScrollableModalBody`, botón secondary sin tint
- [x] Versión app → **1.3.5** (`app.json`, `package.json`)

### Minor release (v1.4.0) — 25/07/2026

- [x] PR review: bracket canvas sin clip vertical; cancel torneo con transitions + limpia reminders; prefs legacy conservadas (`080`); PairCard/`hasEntryFee`; prefs bloqueadas en pending; Chip compartido; audit deps
- [x] Security: shim `vendor/brace-expansion` + overrides (`tar`, `uuid`) → `npm audit --audit-level=high` limpio
- [x] Versión app → **1.4.0** (`app.json`, `package.json`); push a `develop`

### Hotfix cuadro torneos / marcador (v1.4.5) — 28/07/2026

- [x] Cuadro torneo: tarjeta por pareja, tap para registrar resultado/avanzar; modal de marcador; etiquetas de ronda; aviso de uso encima del canvas
- [x] Confirmación irreversible al organizar cuadro; formulario pareja (jugadores primero, nombre opcional al final)
- [x] Marcador: controles en esquina en iOS horizontal/iPad; tutorial y texto con scroll; `allowFontScaling={false}` en UI crítica
- [x] BD: no cancelar torneo al generar final (`081`); cancelar todos los partidos al cancelar torneo (`082`); no notificar validar si resultado ya confirmado (`083`)
- [x] Versión app → **1.4.5** (`app.json`, `package.json`)

### Minor — partidas pasadas y UX parejas (v1.5.0) — 02/08/2026

- [x] Crear partida con `start_at` pasado: bloque «Partida ya jugada» + marcador (sin preselección; nombres de equipo derivados); plantilla completa; resultado directo → ficha `finished`
- [x] Migración `085`: `record_match_result_direct` admite `in_progress` y `finished_no_result`
- [x] Orden UI consistente: integrantes de pareja/equipo antes del nombre (crear/editar partida, modales, PairCard)
- [x] `locales/es.json`: claves nativas bajo `ios` (fix Android `ExtraTranslation` / `lintVitalRelease`)
- [x] Versión app → **1.5.0** (`app.json`, `package.json`)

### Release 1.7 — contactos, stats, ligas (ago. 2026)

- [x] Contacto nativo desde teléfono en perfil ajeno (`expo-contacts` / copia en web) — PRs #139 / #147
- [x] Stats de jugador: ELO, H2H, forma, rivales, compañeros, sedes, podios — mig. `086`+ / PRs #142 / #148
- [x] Badges/logros + showcase (hasta 3) + popup al desbloquear — mig. `094`–`099`
- [x] Leaderboard global/ciudad (tab Clasificación) — mig. `100`
- [x] Ligas: round-robin / open Elo, clasificación, retos, privadas, explore — mig. `086`+ / PRs #143 / #150
- [x] Admin acceso a privados (partidas/torneos/ligas) — mig. `101`
- [x] CI: `GITHUB_TOKEN` mínimo privilegio en workflows — PR #149
- [x] Delete-account: anonimizar FKs de ligas/torneos — mig. `105` (evita 500 `leagues_creator_id_fkey`)
- [x] Security: lifecycle ligas solo cron + gate refresh stats — mig. `106`
- [x] Dependabot #140/#141 + versión app → **1.7.0**
- [x] Documentación alineada (`REQUIREMENTS.md`, `TASKS.md`, `README.md`) en `develop`

### Hotfix v1.7.1 — tests TDD (ago. 2026)

- [x] Characterization tests: 9 services, hooks principales, utils/lib gaps (~420 tests)
- [x] Jest: coverage collectFrom services/hooks/utils/lib; umbrales ≥60% líneas; `docs/testing.md`
- [x] Pre-commit: `jest --findRelatedTests` vía lint-staged
- [x] TDD estricto documentado hacia adelante (rojo → verde → refactor)
- [x] Versión app → **1.7.1** (`app.json`, `package.json`)
- [x] Commit + PR `hotfix/v1.7.1` → `main` (revisor/asignado Japegomez)

### Release 1.8 — amigos e invitaciones a partidas (ago. 2026)

- [x] Sistema de amigos: solicitudes con mensaje, aceptar/rechazar/cancelar, eliminar amistad — mig. `108` / `110`
- [x] Invitaciones a partidas (pareja/rival) al crear o editar equipo; pendientes ocupan plaza de roster — mig. `109`
- [x] Mis Partidas: sección Invitaciones; ficha: banner Aceptar/Rechazar + deeplink WhatsApp
- [x] Resultado `pending_validation` cuando hay rivales invitados (también en partidas pasadas); rechazo cancela partida iniciada/finalizada
- [x] Preferencias push: `notify_on_friend_request` / `notify_on_match_invitation` (perfil + `enqueue_notification` + Edge Function) — mig. `110`
- [x] PostHog: `friend_request_sent`, `friend_request_accepted`, `match_invite_sent`, `match_invite_accepted`
- [x] Versión app → **1.8.0** (`app.json`, `package.json`)
- [x] Búsqueda de usuarios por `display_name` (RPC) — mig. `111`
- [x] Listado de mis invitaciones excluye canceladas — mig. `112`
- [x] Rechazar invitación con resultado confirmado: void + cancelar partida — mig. `113`
- [x] Review follow-ups amigos/invites: cooldown tras rechazo, mensaje ≤200, capacidad al aceptar, auth en `list_match_invitations`, `match_effective_roster_filled` SECURITY DEFINER, grants `badge_showcase`, cancel invites al eliminar amigo — mig. `114`/`115`
- [x] `send_friend_request` devuelve status; `get_profile_with_phone` sin prefs/badge sensibles — mig. `116`
- [x] Review follow-ups 2: escape ILIKE + trgm, `match_status`, `friend_request_accepted`, unique_violation, slim phone RPC — mig. `117` + Edge `process-notifications`
- [x] UX create/detail: capacidad de invites, `isSubmitting` de punta a punta, modal compartir en ficha, invite tab solo en partida standalone editable
- [x] Timeout sesión en segundo plano → **6 h** (`BACKGROUND_SESSION_TIMEOUT_MS`)
- [x] Contrato Descubrir: públicas + privadas con contraseña (docs README/REQUIREMENTS); CA_CONTACT1 incluye copia en web
- [x] Documentación alineada (`REQUIREMENTS.md`, `TASKS.md`, `README.md`)
- [x] Merge `main` (hotfix v1.7.1) en `develop` para desbloquear PR #158

### Hotfix v1.8.1 — Turnstile y contraseñas (ago. 2026)

- [x] Cloudflare Turnstile en login/registro/recuperación (modal al enviar; no OAuth)
  - Site key `EXPO_PUBLIC_TURNSTILE_SITE_KEY`; secret solo en Supabase Auth → Bot and Abuse Protection.
  - Expo Go: hostname del widget **`localhost`**. Release: **`musapp-731e1.web.app`** + página `invite-hosting/public/turnstile.html`.
- [x] Operación Turnstile: site key en EAS `production`, hostnames Cloudflare (`localhost`, `musapp-731e1.web.app`), `turnstile.html` en Firebase Hosting, CAPTCHA activo en Supabase Auth, rebuild nativo con `react-native-webview`
- [x] Política de contraseña: min 8 + mayúscula + minúscula + dígito + símbolo
- [x] Cambio de contraseña en Editar perfil (exige actual; recovery no)
- [x] Security RLS/RPC lockdown mig. `118`; `search_path` helpers de torneo mig. `119`
- [x] Versión app → **1.8.1** (`app.json`, `package.json`)
- [x] README: Turnstile en autenticación, stack y seguridad

### Hotfix v1.8.2 — secret scan y audit allowlist (nov. 2026)

- [x] Secretos: gitleaks en pre-commit Husky + TruffleHog en `.github/workflows/secret-scan.yml` (quitado `gitleaks-action` de `quality.yml`)
- [x] Dependabot: ignore `image-size` (fix 2.x rompe Metro 0.83 / Expo SDK 54)
- [x] `npm-audit-ci.mjs`: allowlist por GHSA (`image-size`, `minimatch` `GHSA-g3hv-75wg-m249`, `glob` `GHSA-3g3m-2fjr-6pw4`); un GHSA nuevo en esos paquetes sigue bloqueando CI
- [x] Versión app → **1.8.2** (`app.json`, `package.json`)

### Ligas — tendencia e individual (dic. 2026)

- [x] Indicador de puestos ▲/▼ + gráfico de trayectoria semanal (top 10) en round-robin, open Elo e individual — mig. `127` / PR #199
- [x] Liga individual (`open_individual`): jugadores, partidos 2 vs 2 manuales, ranking por puntos 3/1 configurable — mig. `128` / PR #200
- [x] Security: un miembro no puede fabricar partidos (debe jugar y cada equipo necesita una cuenta que valide) — mig. `129`
- [x] Hardening tras review: puntos congelados tras `registration`, locks en baja/creación de partido, cron cancela partidos abiertos tras la gracia, RPC `list_league_players` — mig. `130`
- [x] Docs: `REQUIREMENTS` / `TASKS` / `README` alineados con formatos individual + tendencia (CA_LEAGUE6–7, open Elo `end_at` obligatorio)
- [ ] Pendiente: anonimizar nombres copiados en `matches` (equipos/plazas) al borrar cuenta de jugador de liga individual
- [ ] Pendiente: Elo histórico no refleja correcciones de marcador ni victorias auto-confirmadas (open Elo)

---

## UI — Rediseño Ultra Limpio (may. 2026)

> Rama de trabajo: `feature/ui-redesign` (cambios locales sin commit al cierre de sesión).

- [x] Tokens centralizados (`src/theme/colors.ts`, `typography.ts`, `layout.ts`)
- [x] Fuente DM Sans (`@expo-google-fonts/dm-sans`, carga en `_layout.tsx`)
- [x] Mis partidas y Descubrir: listas con filas, separadores y `StatusDot` (sin tarjetas)
- [x] `ScreenHeader` + resto de pantallas/modales migrados al nuevo palette
- [x] FAB speed-dial (`CreateFab`) anclado justo encima de la tab bar (`useBottomTabBarHeight`)
- [x] Espaciado superior unificado (`screenTopPadding`, +12 px extra)
- [x] Toggle mostrar/ocultar contraseña en registro (`Input` + `@expo/vector-icons`)
- [x] Switches de notificaciones en perfil con mayor contraste (y filtros Descubrir al mismo estilo)
- [x] Preview Mis partidas y Descubrir: `ciudad · lugar` (`formatCityAndPlace` + `attachPlaceFields` en dashboard)
- [x] Migración `049` (`list_matches_awaiting_my_result_action` incluye lugar) — aplicada en Supabase remoto
- [x] Cabecera Mis partidas: solo título, sin contador de activas
- [x] Commit + PR `feature/ui-redesign` → `develop` (revisor/asignado Japegomez)
- [x] QA visual rápida en Android / iOS / web tras merge

---

## Release Android — Play Console (may. 2026)

- [x] Flujo GitFlow documentado y PRs `develop` → `main` (#23, #31, #33, #35, #37, #39…)
- [x] Primera subida manual del AAB a **Pruebas internas** (Google exige primer release manual; `eas submit` automático a partir del siguiente)
- [x] App instalable vía enlace de testers internos (`com.javiwacho.musapp`)
- [x] Páginas legales en `docs/` para GitHub Pages (privacidad, eliminación de cuenta; contacto `japenago@gmail.com`) — PR #40 / #41
- [x] Recursos gráficos Play: `assets/play-store/icon-512.png`, `feature-graphic-1024x500.png` + script `export-play-store-graphics.mjs`
- [x] Activar **GitHub Pages** (`/docs`) — live en `https://japegomez.github.io/jugaMUS/`
- [x] Completar ficha Play (textos, capturas, clasificación, política de privacidad)
  - Textos de apoyo en `docs/play-store-listing.md`; ficha completada en Play Console
- [x] Corregir arranque en release (código): `edgeToEdgeEnabled: false`, SplashScreen hasta cargar fuentes
- [x] Variables `EXPO_PUBLIC_*` en EAS + nuevo build `production` + validar login en dispositivo (p. ej. Android 11)
- [x] PR `main` → `develop` para alinear historial tras releases

---

## Release iOS — App Store / TestFlight (may. 2026)

- [x] Apple Developer Program activo; App ID `com.javiwacho.musapp` (Sign In with Apple + Push)
- [x] App creada en App Store Connect (`ascAppId` `6775626292`)
- [x] Primer build iOS `production` + submit a TestFlight (`eas build --platform ios --auto-submit`)
- [x] Textos App Store redactados (promocional, descripción, keywords, URL soporte/privacidad)
- [x] PR #59 mergeado en `develop` (pipeline CI iOS)
- [x] Validar workflow Release en `main` (requiere merge `develop` → `main`)
- [x] Testing interno TestFlight: Sign in with Apple, push, partidas/torneos (QA manual en dispositivo)
- [x] Completar ficha App Store Connect (pegar textos, capturas, App Privacy) y **Submit for Review**

---

## UX — Cuenta y feedback (jun. 2026)

- [x] Feedback en app: `FeedbackModal` + tabla `user_feedback` (migración `059`, RLS usuario/admin)
- [x] Botón «Enviar feedback» en perfil (mismo estilo que Editar perfil, encima de Cerrar sesión)
- [x] Panel admin «Feedback de usuarios» (`/(admin)/feedback`) con filtro por categoría (`issue` / `feature` / `other`)
- [x] Prompt valoración en tienda cada 3 días (`expo-store-review`, `AppRatingPromptHost`); enlace manual «Valorar en la tienda» en iOS/Android
- [x] Fallback valoración: `requestAppStoreRating()` (nativo → URL tienda → mensaje TestFlight); `playStoreUrl` en `app.json`
- [x] Confirmación al cerrar sesión (`SignOutModal`)
- [x] Commit en `develop` (cambios UX cuenta y feedback)
- [x] Integración en `main` vía releases posteriores (PR opcional de cuenta/feedback ya no aplica)
- [x] QA: enviar feedback → ver en panel admin; probar filtros, prompt rating y logout confirm

---

## UX — Mejoras jun. 2026 (sesión 10/06)

- [x] Perfil ajeno: foto o iniciales (`AvatarCircle`, migración `063`)
- [x] Marcador: **Siguiente ronda** en lugar de auto-sumar puntos al completar fases; texto guía cuando el botón está desactivado
- [x] Valorar en tienda: fallback URL + mensaje claro en TestFlight (`storeReview.ts`)
- [x] Admin: botón ✕ en panel → vuelve a `/(tabs)/profile`
- [x] Partidas con enlace: tarjeta invitación + copiar link (`jugamus://matches/{id}`); ruta `src/app/matches/[id].tsx`; `expo-clipboard`
- [x] Torneo: miembros de pareja pueden editarla (migración `062`)
- [x] Torneo: opción 3º/4º puesto (migración `064`, aplicada en remoto)
- [x] Apple Sign In + Hide My Email: nombre legible en perfil (migraciones `060`–`061`, `appleDisplayName.ts`)
- [x] **Commit en `develop`** de todos los cambios locales — integrado en sesiones posteriores
- [x] QA: enlace partida (abrir deep link en otro dispositivo/usuario); 3º/4º puesto end-to-end; marcador Siguiente ronda; perfil ajeno con foto

---

## UX — Privados y Marcador (sesión 25/06)

- [x] Partidas privadas: contraseña del creador, listado en Descubrir (filtro Privadas), grant de acceso antes de unirse (migraciones `066`, `068`)
- [x] Torneos privados: mismo patrón (migración `067`); create/edit con chip Privada + contraseña
- [x] Explore: filtro de visibilidad aplica también a torneos
- [x] Edición parejas: prohibido vaciar jugadores de texto; solo cambiar nombre (migración `069`)
- [x] UI Marcador: botones y pantallas guest renombrados; defaults «Pareja A» / «Pareja B»
- [x] Commits en `develop` (`f6da993`, `d808e07`, `7170584`); releases posteriores a `main`
- [x] Push `develop` + PR → `main` (release) — cubierto por releases 1.2.x
- [x] QA: partida privada (contraseña → ver → unirse); torneo privado; filtro Descubrir Privadas

---

## Backlog general (sin fase asignada)

- [x] Pantalla de Términos y Condiciones (texto estático)
  - Secciones en `src/app/(auth)/terms.tsx`; disclaimer «Texto legal definitivo pendiente de revisión jurídica.»
- [x] Pantalla de Política de Privacidad (texto estático)
  - Secciones en `src/app/(auth)/privacy.tsx`; mismo disclaimer. Rebrand app → **jugaMUS** (`src/constants/app.ts`, `app.json`).
- [x] Flujo de eliminación de cuenta (derecho de supresión RGPD) — ver F1 / PR #21
- [x] Preferencias de notificación avanzadas — integradas en perfil (ver F2 / PR #19); sin pantalla de configuración dedicada
- [x] Icono de app y splash screen — ver Servicios externos Fase 1 / PR #20
- [x] README del proyecto — existe `README.md` (visión, stack, funcionalidades, enlaces a tiendas y docs)
- [x] Tests unitarios de lógica crítica (ago. 2026)
  - Characterization tests: services (9), hooks principales, utils/lib gaps; `docs/testing.md`.
  - Jest coverage gates (≥60% lines) + pre-commit `jest --findRelatedTests` vía lint-staged.
  - TDD estricto obligatorio hacia adelante para features/bugfixes.
- [x] Documentación de variables de entorno (`.env.example`) — incluye `EDGE_CRON_SECRET` para CI
- [x] **Security hardening (may. 2026, rama `chore/security`, migraciones 038–048):** anti-escalada admin, PII lockdown, cron secret, Edge Functions, Sentry, OAuth release
  - `CRON_SECRET` / `EDGE_CRON_SECRET` configurados (Supabase Edge Functions + GitHub) según `.env.example` / docs.
- [x] **`SECURITY.md` (ago. 2026)** — reporte privado de vulnerabilidades; ver también Dependabot en CI/CD hardening.
- [x] **Security review post-sync `main` → `develop` (ago. 2026, migración `106`):**
  - `process_league_lifecycle`: REVOKE PUBLIC/authenticated + cron `match-state-transitions` (igual que torneos).
  - Fix typo REVOKE en migración `104` (`enqueue_player_stats_recompute`) + REVOKE defensivo en `106`.
  - `get_player_stats`: refresh-on-read (ELO + agregados) solo para `auth.uid()` o admin; resto lee cache.
- [x] **Security RLS/RPC (ago. 2026, mig. `118`/`119`):** RLS en cola de stats; SELECT de `match_invitations` y `player_stats` acotado; REVOKE de RPCs de lifecycle/`enqueue_notification`; `search_path` en helpers de torneo. HaveIBeenPwned no disponible en plan Free.
