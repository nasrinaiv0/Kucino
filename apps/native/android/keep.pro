# Rules for R8, which leaves out every part of a library that nothing reaches.
# Each library brings its own rules as well; build.py hands them all over.

# Android starts the app's own classes by name, and tests read them. All of them stay as written.
-keep class dev.kucino.recipes.demo.** { *; }
# Names in a crash report stay readable. The app holds no secret a name could give away.
-dontobfuscate
