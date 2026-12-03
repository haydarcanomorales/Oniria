# Lunentra

![Lunentra](store-assets/feature-graphic-1024x500.png)

Aplicación Android de análisis emocional de sueños mediante IA, diseñada para reconocer patrones personales sin presentar sus lecturas como diagnósticos.

## Estado actual

- Aplicación funcional en dispositivo Android real.
- Interpretaciones de OpenAI y persistencia verificadas.
- Compra de prueba de RevenueCat completada correctamente.
- Base inicial de testers conocidos preparada para la prueba cerrada de Google Play.
- Pendiente de completar el grupo, subir el AAB actualizado e iniciar formalmente la prueba cerrada.

No está publicada todavía como versión de producción.

## Funcionalidades principales

- Cada registro se crea a partir de una lectura de IA y queda disponible en el historial.
- Interpretación, resumen, emociones y patrones profundos mediante OpenAI.
- Horóscopo chino con signo y elemento, carta BaZi de tres o cuatro pilares,
  lectura general, guía diaria cacheada por signo, matiz elemental local,
  historial reciente con notas cifradas y recordatorio configurable.
- Numerología pitagórica con cálculo local auditable de camino de vida, expresión,
  impulso del alma, personalidad, nacimiento, madurez, nombre habitual y números
  compuestos; ciclos personal anual, mensual y diario, microacción, reflexión
  cifrada, revisión semanal y recordatorio configurable. El nombre y la fecha
  permanecen cifrados en el dispositivo; la IA opcional recibe solo la carta derivada.
- Pulso diario local con emoción, intensidad, energía, necesidad, microacción curada,
  comprobación posterior, notas cifradas, revisión semanal y recordatorio configurable.
- Cielo personal tropical con posiciones astronómicas, Ascendente y casas de signo
  completo cuando hay datos suficientes, aspectos natales, tránsito diario, diario de
  resonancia y recordatorio. El cálculo y las reflexiones permanecen en el dispositivo.
- Espejo mensual local que resume y cruza fechas confirmadas entre Pulso, sueños,
  numerología, astrología china y Cielo personal sin atribuir causalidad.
- Uso inicial como invitado y migración posterior a una cuenta.
- Arquitectura local-first con copias privadas opcionales por UID para recuperar el diario y el contexto personal.
- Cifrado local XChaCha20-Poly1305 y almacenamiento seguro de claves.
- Sincronización con Firebase y controles de cuota en servidor.
- Suscripciones y verificación de compras mediante RevenueCat.
- Notificaciones, analítica, rendimiento y reporte de fallos sujetos a consentimiento.
- Eliminación de cuenta y datos asociados.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario Android] --> A[React Native y Expo]
    A --> L[Datos locales cifrados]
    A --> F[Firebase Auth]
    A --> D[Copias privadas en Firestore]
    A --> C[Cloud Functions]
    C --> O[OpenAI Responses API]
    C --> Z[Motor lunisolar y BaZi]
    C --> D[Firestore]
    A --> R[RevenueCat SDK]
    R --> W[Webhook y verificación servidor]
    W --> D
```

Las claves privadas y las llamadas privilegiadas permanecen en servidor. La aplicación reserva cuota antes de una interpretación y la compensa si el proveedor externo falla.

## Tecnologías

| Área | Tecnologías |
| --- | --- |
| Aplicación | React Native 0.81, Expo 54, React 19, JavaScript |
| Backend | Firebase Auth, Firestore, Cloud Functions, App Check |
| IA | OpenAI Responses API |
| Astrología china | Motor lunisolar determinista + redacción estructurada y cacheada |
| Numerología | Motor pitagórico local versionado + lectura editorial o IA opcional |
| Cielo personal | Astronomy Engine MIT + interpretación local versionada |
| Pulso y Espejo | Reglas locales auditables + almacenamiento cifrado |
| Privacidad local | AsyncStorage, SecureStore, XChaCha20-Poly1305 |
| Suscripciones | RevenueCat y Google Play Billing |
| Observabilidad | Analytics, Crashlytics y Performance con consentimiento |
| Entrega | EAS Build, Android App Bundle y Google Play Console |

## Desarrollo local

```bash
npm install
npm run start
```

Para ejecutar la aplicación con todas sus funciones se necesitan proyectos propios de Firebase, OpenAI y RevenueCat. Copia `.env.example` a un archivo local y no incluyas secretos en el repositorio.

## Privacidad y límites

- El historial contiene información personal sensible, se protege localmente mediante cifrado autenticado y solo se copia a Firestore cuando el usuario activa esa opción.
- Los secretos de OpenAI y la verificación de compras se mantienen en backend.
- La aplicación ofrece interpretación y reflexión personal; no realiza diagnóstico clínico ni sustituye atención profesional.
- El horóscopo chino se presenta como tradición cultural y herramienta simbólica;
  no predice hechos ni debe dirigir decisiones importantes.
- La numerología se presenta como tradición simbólica, no como ciencia,
  diagnóstico, destino ni base para decisiones importantes.
- Cielo personal se presenta como astrología simbólica, no como ciencia ni predicción.
- Pulso y el Espejo mensual no diagnostican ni convierten coincidencias en causas.
- La telemetría opcional se activa únicamente después del consentimiento.

## Recursos visuales

<p align="center">
  <img src="screenshots/onboarding-intro-android.png" width="280" alt="Pantalla de introducción de Lunentra" />
</p>

## Autoría

Producto ideado, diseñado y desarrollado íntegramente por **Haydar Cano Morales** mediante un flujo de ingeniería asistida por ChatGPT y Codex.


