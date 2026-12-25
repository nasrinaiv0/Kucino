package dev.kucino.recipes.demo;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Reads a cooking step aloud and hears short commands such as "pause". The page decides what to
 * say and what a word means.
 *
 * <p>Only Android's on-device recognizer is used, so no sound leaves the phone. That recognizer
 * holds the microphone itself and offers no echo cancelling, so words the app is saying at that
 * moment are not passed on ({@link Heard}).
 */
final class Voice {
    static final int PERMISSION = 1;
    /** Errors in a row before giving up. */
    private static final int TRIES = 5;
    private static final long GAP = 150;
    /** Silence takes longer than this to be reported as an error. */
    private static final long QUICK = 500;
    /** How long the app's own words may still come back through the microphone. */
    private static final long ECHO = 1000;

    private final Activity activity;
    private final Consumer<String> page;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AudioManager sound;
    private final AudioFocusRequest focus;

    private final Runnable release = this::release;

    private TextToSpeech mouth;
    private boolean ready;
    /** Tells the engine now starting from one that was closed while it started. */
    private int start;
    private VoiceOrder speech;
    private boolean paused;
    private int utterance;
    /** Where the current utterance starts in the text, and the word it has reached. */
    private int from;
    private int place;
    private String said = "";
    /** What was read just before counts too, because the microphone hears it a moment later. */
    private int lead;
    private long quietSince;

    private Ears ears;
    private Locale waiting;

    Voice(Activity activity, Consumer<String> page) {
        this.activity = activity;
        this.page = page;
        sound = activity.getSystemService(AudioManager.class);
        AudioAttributes kind = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(kind)
                .setOnAudioFocusChangeListener(change -> {
                    // The recognizer borrows the sound too, so a short loss counts only in a call.
                    if (change == AudioManager.AUDIOFOCUS_LOSS
                            || change < 0 && sound.getMode() != AudioManager.MODE_NORMAL) leave();
                }).build();
    }

    void receive(String message) {
        VoiceOrder order = VoiceOrder.of(message);
        if (order == null) return;
        switch (order.kind) {
            case SPEAK -> speak(order);
            case PAUSE -> pause();
            case RESUME -> resume();
            case STOP -> hush();
            case LISTEN -> listen(order.language);
            case DEAFEN -> deafen();
        }
    }

    /**
     * The app went away or a call came. The place in the text is kept, so "resume" still carries
     * on from the same word, but nothing restarts by itself.
     */
    void leave() {
        deafen();
        if (speech == null || paused) return;
        pause();
        tell("interrupted", null, null);
    }

    void close() {
        hush();
        deafen();
        if (mouth != null) mouth.shutdown();
        mouth = null;
        ready = false;
        start++;
    }

    private void tell(String event, String key, Object value) {
        try {
            JSONObject detail = new JSONObject().put("event", event);
            if (key != null) detail.put(key, value);
            page.accept(detail.toString());
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private void speak(VoiceOrder order) {
        hush();
        speech = order;
        String before = isEchoing() ? said.substring(Math.max(0, said.length() - 200)) + " " : "";
        said = before + order.text;
        lead = before.length();
        place = 0;
        if (ready) begin();
        else if (mouth == null) {
            int mine = ++start;
            mouth = new TextToSpeech(activity, status -> main.post(() -> {
                if (mine != start) return;
                ready = status == TextToSpeech.SUCCESS;
                if (ready) {
                    mouth.setOnUtteranceProgressListener(new Progress());
                    mouth.setAudioAttributes(focus.getAudioAttributes());
                    if (speech != null && !paused) begin();
                } else fail("device");
            }));
        }
    }

    private void fail(String why) {
        if (speech == null) return;
        speech = null;
        tell("unavailable", "why", why);
        // The next order tries again from the start.
        if (!ready && mouth != null) {
            mouth.shutdown();
            mouth = null;
        }
    }

    private void begin() {
        if (mouth.setLanguage(speech.language) < TextToSpeech.LANG_AVAILABLE || !speaksHere()) {
            fail("language");
            return;
        }
        mouth.setSpeechRate(speech.rate);
        from = place;
        main.removeCallbacks(release);
        sound.requestAudioFocus(focus);
        // Android cannot pause speech, so it goes on by reading the rest from the same word.
        if (mouth.speak(speech.text.substring(from), TextToSpeech.QUEUE_FLUSH, null, "" + ++utterance)
                != TextToSpeech.SUCCESS) fail("device");
    }

    /** Prefers a voice that works without a server, and refuses the others. */
    private boolean speaksHere() {
        android.speech.tts.Voice now = mouth.getVoice();
        if (now == null || !now.isNetworkConnectionRequired()) return true;
        Set<android.speech.tts.Voice> all = mouth.getVoices();
        if (all == null) return false;
        for (android.speech.tts.Voice other : all) {
            if (!other.isNetworkConnectionRequired()
                    && !other.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
                    && other.getLocale().getLanguage().equals(now.getLocale().getLanguage())
                    && mouth.setVoice(other) == TextToSpeech.SUCCESS) return true;
        }
        return false;
    }

    private void pause() {
        if (speech == null || paused) return;
        paused = true;
        quiet();
    }

    private void resume() {
        if (speech == null || !paused) return;
        paused = false;
        if (ready) begin();
    }

    private void hush() {
        if (speech == null) return;
        // Forgotten first: the page asked for this, so it is not told that speech was cut off.
        speech = null;
        if (!paused) quiet();
        paused = false;
    }

    private void quiet() {
        utterance++;
        quietSince = SystemClock.elapsedRealtime();
        if (mouth != null) mouth.stop();
        main.removeCallbacks(release);
        release.run();
    }

    private void release() { sound.abandonAudioFocusRequest(focus); }

    private boolean isEchoing() {
        return quietSince > 0 && SystemClock.elapsedRealtime() - quietSince < ECHO;
    }

    /** Android calls these from a thread of its own. */
    private final class Progress extends UtteranceProgressListener {
        private void now(String id, Runnable change) {
            main.post(() -> {
                if (speech != null && !paused && id.equals("" + utterance)) change.run();
            });
        }

        private void end(String event) {
            speech = null;
            quietSince = SystemClock.elapsedRealtime();
            // The page sends one sentence at a time. Music must not swell between two of them.
            main.postDelayed(release, 1000);
            tell(event, null, null);
        }

        @Override public void onStart(String id) {}
        @Override public void onRangeStart(String id, int start, int end, int frame) {
            now(id, () -> place = Math.min(from + start, speech.text.length()));
        }
        @Override public void onDone(String id) { now(id, () -> end("spoken")); }
        @Override public void onStop(String id, boolean cut) { now(id, () -> end("interrupted")); }
        @Override public void onError(String id, int code) { now(id, () -> end("interrupted")); }
        @Deprecated @Override public void onError(String id) { onError(id, TextToSpeech.ERROR); }
    }

    private void listen(Locale language) {
        deafen();
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(activity)) {
            tell("unavailable", "why", "device");
        } else if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            waiting = language;
            activity.requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, PERMISSION);
        } else {
            ears = new Ears(language);
            ears.attend.run();
        }
    }

    void answer(boolean granted) {
        Locale language = waiting;
        waiting = null;
        if (language == null) return;
        if (granted) listen(language);
        else tell("refused", "what", "microphone");
    }

    private void deafen() {
        waiting = null;
        if (ears == null) return;
        Ears old = ears;
        ears = null;
        main.removeCallbacks(old.attend);
        old.recognizer.destroy();
        if (old.told) tell("listening", "on", false);
    }

    private void deafen(String event, String key, String value) {
        deafen();
        tell(event, key, value);
    }

    /** One stretch of listening. Android ends each phrase, and the next one starts at once. */
    private final class Ears implements RecognitionListener {
        final SpeechRecognizer recognizer;
        final Runnable attend = this::attend;
        private final Intent wish;
        private boolean told;
        private String last;
        private int failures;
        private long began;

        Ears(Locale language) {
            if (Build.VERSION.SDK_INT < 31) throw new UnsupportedOperationException();
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
            recognizer.setRecognitionListener(this);
            wish = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language.toLanguageTag())
                    .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        }

        private void attend() {
            last = null;
            began = SystemClock.elapsedRealtime();
            recognizer.startListening(wish);
        }

        private boolean over() { return ears != this; }

        private void again(long gap) {
            main.removeCallbacks(attend);
            main.postDelayed(attend, gap);
        }

        private void hear(Bundle results) {
            List<String> best = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (over() || best == null || best.isEmpty() || best.get(0) == null) return;
            failures = 0;
            boolean speaking = speech != null && !paused || isEchoing();
            String phrase = Heard.phrase(best.get(0), speaking ? said : null, lead + place);
            if (phrase == null || phrase.equals(last)) return;
            last = phrase;
            tell("heard", "text", phrase);
        }

        @Override public void onReadyForSpeech(Bundle settings) {
            if (over() || told) return;
            told = true;
            tell("listening", "on", true);
        }
        @Override public void onPartialResults(Bundle results) { hear(results); }
        @Override public void onResults(Bundle results) {
            hear(results);
            if (!over()) again(GAP);
        }

        @Override public void onError(int code) {
            if (over()) return;
            switch (code) {
                case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
                        deafen("unavailable", "why", "language");
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> deafen("refused", "what", "microphone");
                default -> {
                    boolean silence = (code == SpeechRecognizer.ERROR_NO_MATCH
                            || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                            && SystemClock.elapsedRealtime() - began >= QUICK;
                    failures = silence ? 0 : failures + 1;
                    if (failures < TRIES) again(GAP * (failures + 1));
                    else deafen("unavailable", "why", "device");
                }
            }
        }

        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float level) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int type, Bundle values) {}
    }
}
