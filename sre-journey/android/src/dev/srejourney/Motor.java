package dev.srejourney;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * O motor: o engine do jogo (libsjengine.so) num serviço em primeiro plano,
 * para o Android não matar as máquinas quando a tela apaga no metrô.
 * Na primeira vez copia o Ubuntu (assets/ubuntu.tgz) para a pasta do app;
 * o engine abre o pacote e cria uma cópia limpa por fase.
 */
public class Motor extends Service {
    static final String TAG = "sj-motor";
    static final int PORTA = 7778;
    static volatile Process processo;
    static volatile boolean parando;
    PowerManager.WakeLock trava;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "desligar".equals(intent.getAction())) {
            parando = true;
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        avisar();
        parando = false;
        if (processo == null) new Thread(this::ligar, "sj-motor").start();
        return START_STICKY;
    }

    void avisar() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("motor", "Motor do jogo", NotificationManager.IMPORTANCE_LOW));
        PendingIntent abrir = PendingIntent.getActivity(this, 0, new Intent(this, Jogo.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent desligar = PendingIntent.getService(this, 1, new Intent(this, Motor.class).setAction("desligar"), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "motor")
            .setSmallIcon(R.drawable.icone).setContentTitle("SRE Journey")
            .setContentText("As máquinas estão ligadas").setContentIntent(abrir).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Desligar", desligar).build())
            .build();
        startForeground(1, n);
    }

    synchronized void ligar() {
        if (processo != null) return;
        try {
            File dados = new File(getFilesDir(), "jogo");
            dados.mkdirs();
            File pacote = new File(dados, "ubuntu.tgz");
            SharedPreferences pref = getSharedPreferences("motor", MODE_PRIVATE);
            long versao = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
            if (!pacote.exists() || pref.getLong("pacote", 0) != versao) {
                Log.i(TAG, "copiando o Ubuntu");
                try (InputStream in = getAssets().open("ubuntu.tgz"); OutputStream out = new FileOutputStream(pacote)) {
                    byte[] b = new byte[1 << 20];
                    for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
                }
                pref.edit().putLong("pacote", versao).apply();
            }
            String lib = getApplicationInfo().nativeLibraryDir;
            ProcessBuilder pb = new ProcessBuilder(lib + "/libsjengine.so",
                "-addr", "127.0.0.1:" + PORTA,
                "-proot", dados.getAbsolutePath(),
                "-proot-bin", lib + "/libproot.so",
                "-proot-loader", lib + "/libproot-loader.so",
                "-proot-lib", lib,
                "-proot-k3s", lib + "/libk3s.so",
                "-proot-ubuntu", pacote.getAbsolutePath());
            pb.environment().put("HOME", dados.getAbsolutePath());
            pb.environment().put("TMPDIR", getCacheDir().getAbsolutePath());
            pb.redirectErrorStream(true);
            // a execução anterior fica em engine.log.anterior: se o jogo caiu,
            // é lá que está o motivo (o novo log começa do zero)
            File log = new File(dados, "engine.log");
            if (log.exists()) log.renameTo(new File(dados, "engine.log.anterior"));
            pb.redirectOutput(log);
            trava = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sj:motor");
            trava.acquire();
            // se o engine cair sem ninguém mandar, sobe de novo (o progresso
            // está em disco). Três quedas em menos de um minuto: desiste,
            // para não ficar num laço; o motivo está no engine.log.anterior.
            long[] quedas = new long[3];
            for (int i = 0; !parando; i++) {
                processo = pb.start();
                int code = processo.waitFor();
                Log.w(TAG, "o engine saiu com " + code);
                if (parando) break;
                long agora = System.currentTimeMillis();
                if (agora - quedas[i % 3] < 60_000) { Log.e(TAG, "o engine caiu 3 vezes em 1 minuto"); break; }
                quedas[i % 3] = agora;
                log.renameTo(new File(dados, "engine.log.anterior"));
                Thread.sleep(1500);
            }
        } catch (Exception e) {
            Log.e(TAG, "o motor não ligou", e);
        } finally {
            processo = null;
            if (trava != null && trava.isHeld()) trava.release();
        }
    }

    @Override public void onDestroy() {
        parando = true;
        Process p = processo;
        if (p != null) p.destroy(); // o engine desliga as máquinas (o proot morre junto)
        if (trava != null && trava.isHeld()) trava.release();
        super.onDestroy();
    }
}
