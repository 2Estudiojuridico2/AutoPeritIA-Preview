package com.autoperitia.app

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class CameraCaptureActivity : AppCompatActivity() {
    companion object {
        const val EXTRA_FILES = "autoperitia_camera_files"
        private const val REQUEST_CAMERA = 7402
    }

    private lateinit var previewView: PreviewView
    private lateinit var captureButton: Button
    private lateinit var finishButton: Button
    private lateinit var status: TextView
    private lateinit var cameraExecutor: ExecutorService
    private var imageCapture: ImageCapture? = null
    private val capturedFiles = arrayListOf<String>()
    private var captureInProgress = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        cameraExecutor = Executors.newSingleThreadExecutor()
        buildInterface()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            startCamera()
        } else {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), REQUEST_CAMERA)
        }
    }

    private fun buildInterface() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18, 18, 18, 18)
            setBackgroundColor(android.graphics.Color.BLACK)
        }
        previewView = PreviewView(this).apply {
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
        }
        status = TextView(this).apply {
            text = "Preparando cámara…"
            setTextColor(android.graphics.Color.WHITE)
            gravity = Gravity.CENTER
            textSize = 15f
            setPadding(8, 14, 8, 14)
        }
        captureButton = Button(this).apply {
            text = "TOMAR FOTOGRAFÍA"
            isEnabled = false
            setOnClickListener { takePhoto() }
        }
        finishButton = Button(this).apply {
            text = "FINALIZAR Y AGREGAR AL ANEXO I"
            setOnClickListener { finishSession() }
        }
        root.addView(previewView)
        root.addView(status)
        root.addView(captureButton)
        root.addView(finishButton)
        setContentView(root)
    }

    private fun startCamera() {
        val providerFuture = ProcessCameraProvider.getInstance(this)
        providerFuture.addListener({
            try {
                val provider = providerFuture.get()
                val preview = Preview.Builder().build().also { it.setSurfaceProvider(previewView.surfaceProvider) }
                val capture = ImageCapture.Builder()
                    .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                    .setJpegQuality(95)
                    .build()
                imageCapture = capture
                provider.unbindAll()
                provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, capture)
                captureButton.isEnabled = true
                status.text = "0 fotografías tomadas. Podés continuar tomando todas las necesarias."
            } catch (error: Exception) {
                status.text = "No se pudo iniciar la cámara: ${error.localizedMessage ?: "error"}"
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun takePhoto() {
        val capture = imageCapture ?: return
        if (captureInProgress) return
        captureInProgress = true
        captureButton.isEnabled = false
        val folder = File(filesDir, "camera-inbox").apply { mkdirs() }
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss_SSS", Locale.US).format(Date())
        val output = File(folder, "autoperitia_${stamp}.jpg")
        val options = ImageCapture.OutputFileOptions.Builder(output).build()
        capture.takePicture(options, cameraExecutor, object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(result: ImageCapture.OutputFileResults) {
                runOnUiThread {
                    capturedFiles.add(output.name)
                    status.text = "${capturedFiles.size} fotografía(s) guardadas. Podés tomar otra o finalizar."
                    captureInProgress = false
                    captureButton.isEnabled = true
                }
            }
            override fun onError(exception: ImageCaptureException) {
                runOnUiThread {
                    status.text = "No se pudo guardar la toma: ${exception.localizedMessage ?: "error"}"
                    captureInProgress = false
                    captureButton.isEnabled = true
                }
            }
        })
    }

    private fun finishSession() {
        if (captureInProgress) {
            status.text = "Esperá a que termine de guardarse la fotografía."
            return
        }
        val result = intent.putStringArrayListExtra(EXTRA_FILES, capturedFiles)
        setResult(if (capturedFiles.isEmpty()) Activity.RESULT_CANCELED else Activity.RESULT_OK, result)
        finish()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_CAMERA) {
            if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) startCamera()
            else {
                status.text = "Permiso de cámara denegado. No se tomó ninguna fotografía."
                captureButton.isEnabled = false
            }
        }
    }

    @Deprecated("Deprecated in Android API; retained for compatibility with the generated Activity")
    override fun onBackPressed() {
        finishSession()
    }

    override fun onDestroy() {
        super.onDestroy()
        if (::cameraExecutor.isInitialized) cameraExecutor.shutdown()
    }
}
