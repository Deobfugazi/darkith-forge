package com.darkith.transliaison

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.android.apksig.ApkSigner
import java.io.File
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.util.Calendar
import javax.security.auth.x500.X500Principal

/**
 * Signs forged APKs with a non-exportable AndroidKeyStore key.
 *
 * The private key is generated inside the device keystore and is never copied into APK assets,
 * source files, or the shared filesystem. The same alias is reused across app updates. Clearing
 * app data or uninstalling the host app may destroy this identity; child APKs signed by a lost
 * identity can no longer be updated in place.
 */
class ApkSignerRunner(private val context: Context) {
    companion object {
        private const val STORE = "AndroidKeyStore"
        private const val ALIAS = "com.darkith.transliaison.child-apk-signing.v1"
    }

    private data class SigningIdentity(val key: PrivateKey, val certificate: X509Certificate)

    private fun identity(): SigningIdentity {
        val store = KeyStore.getInstance(STORE).apply { load(null) }
        if (!store.containsAlias(ALIAS)) {
            val start = Calendar.getInstance()
            val end = Calendar.getInstance().apply { add(Calendar.YEAR, 30) }
            val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, STORE)
            generator.initialize(
                KeyGenParameterSpec.Builder(
                    ALIAS,
                    KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
                )
                    .setKeySize(2048)
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1)
                    .setCertificateSubject(X500Principal("CN=Darkith Child APK Signing,O=Darkith,C=PH"))
                    .setCertificateSerialNumber(BigInteger("1"))
                    .setCertificateNotBefore(start.time)
                    .setCertificateNotAfter(end.time)
                    .setUserAuthenticationRequired(false)
                    .build()
            )
            generator.generateKeyPair()
        }

        val key = store.getKey(ALIAS, null) as? PrivateKey
            ?: throw IllegalStateException("AndroidKeyStore private key unavailable")
        val cert = store.getCertificate(ALIAS) as? X509Certificate
            ?: throw IllegalStateException("AndroidKeyStore signing certificate unavailable")
        cert.checkValidity()
        return SigningIdentity(key, cert)
    }

    fun sign(inputApk: File, outputApk: File) {
        require(inputApk.isFile && inputApk.length() > 0L) { "input APK is missing or empty" }
        require(inputApk.canonicalFile != outputApk.canonicalFile) { "input and output APK must differ" }
        outputApk.parentFile?.mkdirs()
        val id = identity()
        val signer = ApkSigner.Builder(
            listOf(ApkSigner.SignerConfig.Builder("darkith", id.key, listOf(id.certificate)).build())
        )
            .setInputApk(inputApk)
            .setOutputApk(outputApk)
            .setV1SigningEnabled(true)
            .setV2SigningEnabled(true)
            .setV3SigningEnabled(true)
            .build()
        signer.sign()
        if (!outputApk.isFile || outputApk.length() == 0L) {
            outputApk.delete()
            throw IllegalStateException("APK signer produced no output")
        }
    }
}
