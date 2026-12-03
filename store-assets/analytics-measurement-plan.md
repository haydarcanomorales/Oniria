# Plan de medición de Lunentra

## Principios

- La medición requiere consentimiento explícito y puede revocarse desde la app.
- No se envían sueños, respuestas del perfil, emociones escritas ni contenido de IA.
- No se usan identificadores publicitarios ni personalización de anuncios.
- Google Analytics recibe eventos anónimos; Firestore conserva la copia operativa
  autenticada de los mismos eventos solo cuando existe consentimiento.

## Eventos y finalidad

| Etapa | Evento | Uso |
|---|---|---|
| Entrada | `screen_view` | Navegación y adopción de pantallas |
| Intención | `home_primary_cta_clicked` | Inicio del flujo principal |
| Activación | `guest_demo_completed` | Invitados que alcanzan el primer valor |
| Activación | `dream_interpretation_completed` | Lecturas completadas |
| Cuenta | `account_cta_clicked` | Interés en crear cuenta |
| Cuenta | `account_conversion_completed` | Conversión de invitado a cuenta |
| Retención | `monthly_analysis_generated` | Adopción de la función avanzada |
| Descubrimiento | `chinese_horoscope_opened` | Apertura de la nueva sección y superficie de origen |
| Activación | `chinese_profile_saved` / `chinese_natal_completed` | Creación completa del perfil y carta china |
| Retención diaria | `chinese_daily_opened` | Consulta de la lectura correspondiente al día local |
| Hábito | `pulse_opened` / `pulse_observation_completed` / `pulse_saved` | Finalización del bucle de observación sin medir la emoción, necesidad, nota ni resultado |
| Descubrimiento | `personal_sky_opened` / `personal_sky_profile_saved` | Adopción y completitud técnica de Cielo personal |
| Retención diaria | `personal_sky_daily_opened` / `personal_sky_reflection_saved` | Consulta y guardado, sin enviar la reflexión ni su resonancia |
| Valor acumulado | `integrated_review_opened` | Apertura del Espejo mensual |
| Monetización | `paywall_shown` | Exposición al plan Premium |
| Monetización | `paywall_dismissed` | Abandono del paywall |
| Monetización | `purchase_started` | Inicio de compra |
| Monetización | `purchase_succeeded` | Compra validada |
| Monetización | `purchase_failed` | Fallo de compra por código |
| Restauración | `restore_started` / `restore_succeeded` / `restore_failed` | Salud del flujo de restauración |

## Eventos clave de GA4

- `dream_interpretation_completed`: activación principal.
- `account_conversion_completed`: conversión a cuenta persistente.
- `purchase_succeeded`: conversión Premium.

## Configuración de la propiedad GA4

- Propiedad: `Lunentra App` (`550231971`).
- Zona horaria y moneda: España (hora peninsular) y EUR.
- Sector: Salud; Google Signals y la recogida granular de ubicación/dispositivo
  permanecen desactivados.
- Conservación de eventos y usuarios: 14 meses, reiniciada con nueva actividad.

## Dimensiones

### Propiedades de usuario

- `account_type`: `signed_out`, `guest`, `free` o `premium`.
- `premium_status`: `active` o `inactive`.

### Parámetros de evento

- `reason`: origen del paywall o acción.
- `source`: superficie que originó la acción.
- `package_id`: paquete de suscripción seleccionado.
- `account_type`: segmento en el momento del evento.
- `method`: método usado para convertir una cuenta invitada.
- `code`: código técnico seguro de un fallo.

## Embudos y cuadros de mando

1. Activación: `home_primary_cta_clicked` → `dream_interpretation_completed`.
2. Cuenta: `guest_demo_completed` → `account_cta_clicked` → `account_conversion_completed`.
3. Premium: `paywall_shown` → `purchase_started` → `purchase_succeeded`.
4. Retención: usuarios activos D1, D7 y D30, más `monthly_analysis_generated`.
5. Horóscopo chino: `chinese_horoscope_opened` → `chinese_profile_saved` →
   `chinese_daily_opened`, con repetición en días distintos.
6. Calidad: usuarios sin fallos, fallos por versión, ANR y no fatales.
7. Rendimiento: inicio de app, renderizado de pantallas y latencia de cada `callable_*`.
8. Pulso: `pulse_opened` → `pulse_observation_completed` → `pulse_saved`, con
   repetición en al menos tres días de la primera semana.
9. Cielo personal: `personal_sky_opened` → `personal_sky_profile_saved` →
   `personal_sky_daily_opened` → `personal_sky_reflection_saved`.
10. Valor acumulado: apertura de `integrated_review_opened` después de cinco días
    con cualquier observación significativa.

## Criterios de salud iniciales

- Activación principal: establecer la línea base tras las primeras 100 instalaciones consentidas.
- Conversión de paywall: establecer la línea base tras 100 exposiciones consentidas.
- Usuarios sin fallos: objetivo mínimo de 99,5 %.
- ANR: objetivo inferior al 0,47 %.
- Latencia p95 de funciones interactivas: objetivo inferior a 8 segundos, separando las llamadas de IA.
