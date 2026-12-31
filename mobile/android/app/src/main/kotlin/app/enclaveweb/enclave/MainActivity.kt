package app.enclaveweb.enclave

import android.content.Intent
import android.os.Bundle
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine

/** A fragment activity, because the fingerprint question of Android needs one. */
class MainActivity : FlutterFragmentActivity() {
    private var phone: Phone? = null
    private var talk: Talk? = null
    private var update: Update? = null
    private lateinit var news: News
    private lateinit var share: Share

    override fun onCreate(savedInstanceState: Bundle?) {
        news = News(this)
        share = Share(this)
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) { news.read(intent); share.read(intent) }
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        news.read(intent)
        share.read(intent)
    }
    override fun onResume() {
        super.onResume()
        news.resumed()
    }
    override fun onDestroy() {
        news.close()
        share.close()
        super.onDestroy()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        phone = Phone(this, flutterEngine.dartExecutor.binaryMessenger)
        talk = Talk(this, flutterEngine.dartExecutor.binaryMessenger)
        update = Update(this, flutterEngine.dartExecutor.binaryMessenger)
        news.join(flutterEngine.dartExecutor.binaryMessenger)
        share.join(flutterEngine.dartExecutor.binaryMessenger)
    }
    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        phone?.close()
        phone = null
        talk?.close()
        talk = null
        update?.close()
        update = null
        super.cleanUpFlutterEngine(flutterEngine)
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        if (phone?.answered(requestCode) != true && !news.answered(requestCode)) super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }
}
