import { copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const android = path.join(root, 'android');
const packagePath = 'com/autoperitia/app';
const javaRoot = path.join(android, 'app/src/main/java', packagePath);
const sourceRoot = path.join(root, 'android-camera/app/src/main/java', packagePath);
await mkdir(javaRoot, { recursive: true });
await unlink(path.join(javaRoot, 'MainActivity.java')).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
for (const file of ['MainActivity.kt', 'CameraSessionPlugin.kt', 'CameraCaptureActivity.kt']) {
  await copyFile(path.join(sourceRoot, file), path.join(javaRoot, file));
}
const manifestPath = path.join(android, 'app/src/main/AndroidManifest.xml');
let manifest = await readFile(manifestPath, 'utf8');
if (!manifest.includes('android.permission.CAMERA')) {
  manifest = manifest.replace(/<application\b/, '<uses-permission android:name="android.permission.CAMERA" />\n\n    <application');
}
if (!manifest.includes('com.autoperitia.app.CameraCaptureActivity')) {
  manifest = manifest.replace(/<\/application>/, `    <activity
            android:name="com.autoperitia.app.CameraCaptureActivity"
            android:exported="false"
            android:screenOrientation="portrait"
            android:theme="@style/Theme.AppCompat.NoActionBar" />
    </application>`);
}
await writeFile(manifestPath, manifest);
const gradlePath = path.join(android, 'app/build.gradle');
let gradle = await readFile(gradlePath, 'utf8');
const dependencies = [
  '    implementation "androidx.camera:camera-camera2:1.4.2"',
  '    implementation "androidx.camera:camera-lifecycle:1.4.2"',
  '    implementation "androidx.camera:camera-view:1.4.2"',
  '    implementation "androidx.appcompat:appcompat:1.7.0"'
];
for (const dependency of dependencies) {
  const artifact = dependency.split('"')[1];
  if (!gradle.includes(artifact)) {
    const match = gradle.match(/dependencies\s*\{/);
    if (!match) throw new Error('No se encontró el bloque dependencies en app/build.gradle.');
    const start = match.index + match[0].length;
    gradle = gradle.slice(0, start) + '\n' + dependency + gradle.slice(start);
  }
}
await writeFile(gradlePath, gradle);
console.log('Fuentes CameraX, permiso y dependencias instalados en el proyecto Android generado.');
