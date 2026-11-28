package com.nicarao.lunentra

import android.app.Activity
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallState
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

class PlayInAppUpdatesModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  private val appUpdateManager: AppUpdateManager =
    AppUpdateManagerFactory.create(reactContext)

  private val installStateListener = InstallStateUpdatedListener { state ->
    emitInstallState(state)
  }

  init {
    appUpdateManager.registerListener(installStateListener)
  }

  override fun getName(): String = MODULE_NAME

  override fun getConstants(): Map<String, Any> = mapOf(
    "installedVersionName" to BuildConfig.VERSION_NAME,
    "installedVersionCode" to BuildConfig.VERSION_CODE
  )

  @ReactMethod
  fun checkForUpdate(promise: Promise) {
    appUpdateManager.appUpdateInfo
      .addOnSuccessListener { info ->
        val installStatus = info.installStatus()
        val flexibleAllowed = info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
        val isAvailable =
          info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
            flexibleAllowed

        promise.resolve(Arguments.createMap().apply {
          putBoolean("available", isAvailable)
          putBoolean("flexibleAllowed", flexibleAllowed)
          putBoolean("downloaded", installStatus == InstallStatus.DOWNLOADED)
          putBoolean(
            "inProgress",
            installStatus == InstallStatus.PENDING ||
              installStatus == InstallStatus.DOWNLOADING ||
              installStatus == InstallStatus.INSTALLING
          )
          putInt("installStatus", installStatus)
          putInt("availableVersionCode", info.availableVersionCode())
          putInt("priority", info.updatePriority())
          info.clientVersionStalenessDays()?.let {
            putInt("stalenessDays", it)
          }
        })
      }
      .addOnFailureListener { error ->
        promise.reject(
          "PLAY_UPDATE_CHECK_FAILED",
          "Google Play no pudo comprobar si hay una actualización.",
          error
        )
      }
  }

  @ReactMethod
  fun startFlexibleUpdate(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject(
        "PLAY_UPDATE_NO_ACTIVITY",
        "No hay una pantalla activa para abrir Google Play."
      )
      return
    }

    appUpdateManager.appUpdateInfo
      .addOnSuccessListener { info ->
        val canStart =
          info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)

        if (!canStart) {
          promise.resolve(Arguments.createMap().apply {
            putBoolean("started", false)
            putString("reason", "not-available")
          })
          return@addOnSuccessListener
        }

        val options = AppUpdateOptions
          .newBuilder(AppUpdateType.FLEXIBLE)
          .build()

        appUpdateManager.startUpdateFlow(info, activity, options)
          .addOnSuccessListener { resultCode ->
            val accepted = resultCode == Activity.RESULT_OK

            if (!accepted) {
              emitStatus(
                if (resultCode == Activity.RESULT_CANCELED) "CANCELED" else "FAILED"
              )
            }

            promise.resolve(Arguments.createMap().apply {
              putBoolean("started", accepted)
              putInt("resultCode", resultCode)
            })
          }
          .addOnFailureListener { error ->
            emitStatus("FAILED")
            promise.reject(
              "PLAY_UPDATE_START_FAILED",
              "No se pudo abrir el flujo de actualización de Google Play.",
              error
            )
          }
      }
      .addOnFailureListener { error ->
        promise.reject(
          "PLAY_UPDATE_CHECK_FAILED",
          "Google Play no pudo preparar la actualización.",
          error
        )
      }
  }

  @ReactMethod
  fun completeFlexibleUpdate(promise: Promise) {
    appUpdateManager.completeUpdate()
      .addOnSuccessListener {
        promise.resolve(true)
      }
      .addOnFailureListener { error ->
        promise.reject(
          "PLAY_UPDATE_COMPLETE_FAILED",
          "No se pudo completar la actualización.",
          error
        )
      }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // React Native requiere este método para los emisores de eventos nativos.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // El listener de Play se comparte durante toda la vida del módulo.
  }

  override fun invalidate() {
    appUpdateManager.unregisterListener(installStateListener)
    super.invalidate()
  }

  private fun emitInstallState(state: InstallState) {
    val status = when (state.installStatus()) {
      InstallStatus.PENDING -> "PENDING"
      InstallStatus.DOWNLOADING -> "DOWNLOADING"
      InstallStatus.DOWNLOADED -> "DOWNLOADED"
      InstallStatus.INSTALLING -> "INSTALLING"
      InstallStatus.INSTALLED -> "INSTALLED"
      InstallStatus.CANCELED -> "CANCELED"
      InstallStatus.FAILED -> "FAILED"
      else -> "UNKNOWN"
    }

    val totalBytes = state.totalBytesToDownload()
    val downloadedBytes = state.bytesDownloaded()
    val progress = if (totalBytes > 0) {
      downloadedBytes.toDouble() / totalBytes.toDouble()
    } else {
      0.0
    }

    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT_NAME, Arguments.createMap().apply {
        putString("status", status)
        putDouble("progress", progress.coerceIn(0.0, 1.0))
        putDouble("bytesDownloaded", downloadedBytes.toDouble())
        putDouble("totalBytes", totalBytes.toDouble())
        if (state.installErrorCode() != 0) {
          putInt("errorCode", state.installErrorCode())
        }
      })
  }

  private fun emitStatus(status: String) {
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT_NAME, Arguments.createMap().apply {
        putString("status", status)
        putDouble("progress", 0.0)
      })
  }

  companion object {
    private const val MODULE_NAME = "LunentraInAppUpdates"
    private const val EVENT_NAME = "LunentraUpdateState"
  }
}
