package com.autoperitia.app

import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        registerPlugin(CameraSessionPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
