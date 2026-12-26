package com.autoperitia.app

import android.app.Activity
import android.content.Intent
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray

@CapacitorPlugin(name = "CameraSession")
class CameraSessionPlugin : Plugin() {

    @PluginMethod
    fun captureSession(call: PluginCall) {
        val intent = Intent(context, CameraCaptureActivity::class.java)
        startActivityForResult(call, intent, "handleCaptureSession")
    }

    @ActivityCallback
    private fun handleCaptureSession(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK) {
            call.resolve(JSObject().put("cancelled", true).put("files", JSArray()))
            return
        }
        val names = result.data?.getStringArrayListExtra(CameraCaptureActivity.EXTRA_FILES) ?: arrayListOf()
        val files = JSArray()
        names.forEach { name ->
            val item = JSObject()
            item.put("name", name)
            item.put("path", java.io.File(context.filesDir, "camera-inbox/$name").absolutePath)
            files.put(item)
        }
        call.resolve(JSObject().put("cancelled", false).put("files", files))
    }

    @PluginMethod
    fun acknowledgeFiles(call: PluginCall) {
        val names = call.getArray("names") ?: JSArray()
        var removed = 0
        for (index in 0 until names.length()) {
            val name = names.optString(index, "")
            if (name.isBlank() || name.contains("/") || name.contains("\\")) continue
            val file = java.io.File(context.filesDir, "camera-inbox/$name")
            if (file.isFile && file.delete()) removed++
        }
        call.resolve(JSObject().put("removed", removed))
    }

    @PluginMethod
    fun listPendingFiles(call: PluginCall) {
        val folder = java.io.File(context.filesDir, "camera-inbox")
        val pending = JSArray()
        folder.listFiles()?.filter { it.isFile && it.extension.equals("jpg", true) }?.forEach { file ->
            pending.put(JSObject().put("name", file.name).put("path", file.absolutePath).put("bytes", file.length()))
        }
        call.resolve(JSObject().put("files", pending))
    }
}
