package com.darkith.transliaison

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.android.apksig.ApkSigner
import java.io.File
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate

/**
 * Signs forged APKs with a device-bound key held in the Android Keystore.
 *
 * No private key or certificate is shipped in assets or the APK. The key is generated on first
 * use (RSA-2048, non-extractable) and the platform issues its self-signed certificate.
 * Consequences: the key cannot leave the device, and it is lost if app data is cleared or the app
 * is uninstalled; apps minted before then will carry a different signing identity.
 * Device behaviour is not verified in the sandbox.
 */
class ApkSignerRunner(@Suppress("unused") private val context: Context) {

    private fun ensureKey(): Pair<PrivateKey, X509Certificate> {
        val ks = KeyStore.getInstance(PROVIDER).apply { load(null) }
        if (!ks.containsAlias(ALIAS)) {
            val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                .setKeySize(2048)
                .setDigests(KeyProperties.DIGEST_SHA1, KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA512)
                .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1)
                .build()
            KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, PROVIDER).apply {
                initialize(spec)
                generateKeyPair()
            }
        }
        val key = ks.getKey(ALIAS, null) as? PrivateKey
            ?: throw IllegalStateException("keystore key '$ALIAS' unavailable")
        val cert = ks.getCertificate(ALIAS) as? X509Certificate
            ?: throw IllegalStateException("keystore certificate '$ALIAS' unavailable")
        return key to cert
    }

    fun sign(inputApk: File, outputApk: File) {
        val (privateKey, cert) = ensureKey()
        val signer = ApkSigner.Builder(listOf(
            ApkSigner.SignerConfig.Builder("darkith", privateKey, listOf(cert)).build()
        ))
            .setInputApk(inputApk)
            .setOutputApk(outputApk)
            .setV1SigningEnabled(true)
            .setV2SigningEnabled(true)
            .setV3SigningEnabled(true)
            .build()
        signer.sign()
    }

    companion object {
        const val PROVIDER = "AndroidKeyStore"
        const val ALIAS = "darkith_child_signing_v1"
    }
}
