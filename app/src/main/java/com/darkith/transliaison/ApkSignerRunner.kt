package com.darkith.transliaison

import android.content.Context
import com.android.apksig.ApkSigner
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.security.KeyFactory
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.Signature
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.spec.PKCS8EncodedKeySpec

/**
 * Signs forged and self-rebuilt APKs with ONE signing identity that survives uninstall and reinstall.
 * The identity (RSA-2048 key + self-signed certificate) is generated once and stored as a single file,
 * /sdcard/Darkith/keys/darkith_signing_v2.key, written atomically (temp file, then rename). Every later
 * build, including after the app is uninstalled and reinstalled, loads that same file, so every APK
 * carries the same certificate and Android installs it as an update instead of reporting a conflict.
 * Trade-off, chosen deliberately: the earlier Android-Keystore key was non-extractable but died with
 * the app, so no rebuilt APK could ever update the installed app after a reinstall. This key lives in
 * shared storage, so any app with all-files access could read it. Back the file up; never commit it.
 * Refuses to continue (never silently makes a different key) if the file exists but is unreadable,
 * corrupt, or does not match its certificate.
 * File format: "DKSIGN1\n" | int32 pk8Length | PKCS#8 private key | X.509 certificate (DER, to end of file).
 */
class ApkSignerRunner(@Suppress("unused") private val context: Context) {

    private fun ensureKey(): Pair<PrivateKey, X509Certificate> {
        val dir = File(KEY_DIR)
        val f = File(dir, KEY_FILE)
        if (f.exists()) return load(f)
        if (!dir.isDirectory && !dir.mkdirs() && !dir.isDirectory) {
            throw IllegalStateException("cannot create $KEY_DIR; the signing key must persist outside the app")
        }
        val kpg = KeyPairGenerator.getInstance("RSA")
        kpg.initialize(2048)
        val kp = kpg.generateKeyPair()
        val certDer = selfSignedCert(kp, SUBJECT_CN)
        val pk8 = kp.private.encoded
        val buf = ByteArrayOutputStream()
        DataOutputStream(buf).use { o ->
            o.write(MAGIC.toByteArray(Charsets.US_ASCII))
            o.writeInt(pk8.size)
            o.write(pk8)
            o.write(certDer)
        }
        val tmp = File(dir, KEY_FILE + ".tmp")
        tmp.writeBytes(buf.toByteArray())
        if (!tmp.renameTo(f)) {
            tmp.delete()
            throw IllegalStateException("cannot store the signing key at ${f.path}")
        }
        return load(f) // read back exactly what a later run will read
    }

    private fun load(f: File): Pair<PrivateKey, X509Certificate> {
        try {
            val all = f.readBytes()
            val magic = MAGIC.toByteArray(Charsets.US_ASCII)
            if (all.size < magic.size + 4 || !all.copyOfRange(0, magic.size).contentEquals(magic)) {
                throw IllegalStateException("not a Darkith signing key file")
            }
            val inp = DataInputStream(ByteArrayInputStream(all, magic.size, all.size - magic.size))
            val n = inp.readInt()
            val start = magic.size + 4
            if (n <= 0 || start + n >= all.size) throw IllegalStateException("truncated key file")
            val pk8 = all.copyOfRange(start, start + n)
            val certDer = all.copyOfRange(start + n, all.size)
            val key = KeyFactory.getInstance("RSA").generatePrivate(PKCS8EncodedKeySpec(pk8))
            val cert = CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(certDer)) as X509Certificate
            // the key must match the certificate, or a build would produce an APK that cannot install
            val probe = byteArrayOf(1, 2, 3)
            val sg = Signature.getInstance("SHA256withRSA").apply { initSign(key); update(probe) }.sign()
            val ok = Signature.getInstance("SHA256withRSA").apply { initVerify(cert.publicKey); update(probe) }.verify(sg)
            if (!ok) throw IllegalStateException("private key does not match its certificate")
            return key to cert
        } catch (e: Exception) {
            throw IllegalStateException("signing key file ${f.path} is unusable (${e.message}); it was NOT replaced, restore your backup or move it aside on purpose", e)
        }
    }

    /** SHA-256 of the certificate every APK built here carries (hex, lowercase). Creates the key on first use. */
    fun certSha256(): String {
        val cert = ensureKey().second
        return MessageDigest.getInstance("SHA-256").digest(cert.encoded).joinToString("") { "%02x".format(it) }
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

    // ---- minimal DER builder for a self-signed X.509 v3 certificate (SHA256withRSA, no extensions) ----

    private fun hex(s: String): ByteArray = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

    private fun derLen(n: Int): ByteArray = when {
        n < 128 -> byteArrayOf(n.toByte())
        n < 256 -> byteArrayOf(0x81.toByte(), n.toByte())
        else -> byteArrayOf(0x82.toByte(), (n shr 8).toByte(), n.toByte())
    }

    private fun tlv(tag: Int, vararg parts: ByteArray): ByteArray {
        val body = ByteArrayOutputStream()
        for (p in parts) body.write(p)
        val b = body.toByteArray()
        val o = ByteArrayOutputStream()
        o.write(tag)
        o.write(derLen(b.size))
        o.write(b)
        return o.toByteArray()
    }

    private fun dn(cn: String): ByteArray =
        tlv(0x30, tlv(0x31, tlv(0x30, hex("0603550403"), tlv(0x0C, cn.toByteArray(Charsets.UTF_8)))))

    private fun genTime(s: String): ByteArray = tlv(0x18, s.toByteArray(Charsets.US_ASCII))

    private fun selfSignedCert(kp: KeyPair, cn: String): ByteArray {
        val serial = ByteArray(16)
        SecureRandom().nextBytes(serial)
        serial[0] = ((serial[0].toInt() and 0x7f) or 0x01).toByte()
        val sigAlg = tlv(0x30, hex("06092a864886f70d01010b"), hex("0500"))
        val tbs = tlv(
            0x30,
            tlv(0xA0, tlv(0x02, byteArrayOf(2))),
            tlv(0x02, serial),
            sigAlg,
            dn(cn),
            tlv(0x30, genTime("20260101000000Z"), genTime("21260101000000Z")),
            dn(cn),
            kp.public.encoded
        )
        val sig = Signature.getInstance("SHA256withRSA").apply { initSign(kp.private); update(tbs) }.sign()
        val bits = ByteArray(sig.size + 1)
        System.arraycopy(sig, 0, bits, 1, sig.size)
        return tlv(0x30, tbs, sigAlg, tlv(0x03, bits))
    }

    companion object {
        const val KEY_DIR = "/sdcard/Darkith/keys"
        const val KEY_FILE = "darkith_signing_v2.key"
        const val SUBJECT_CN = "Darkith Homekeeper signing"
        const val MAGIC = "DKSIGN1\n"
    }
}
