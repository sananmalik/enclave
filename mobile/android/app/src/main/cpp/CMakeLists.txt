# libsodium.so: the same library, and the same version line, that locks messages on the website.
# There is no official ready-made file for Android, so it is built here from the released source.
# The hash below is of the file whose signature by libsodium's author was checked with his public key.
cmake_minimum_required(VERSION 3.22)
project(enclave_sodium C)

include(FetchContent)
FetchContent_Declare(sodium_source
  URL https://download.libsodium.org/libsodium/releases/libsodium-1.0.23.tar.gz
      https://github.com/jedisct1/libsodium/releases/download/1.0.23-RELEASE/libsodium-1.0.23.tar.gz
  URL_HASH SHA256=7a43b97568d3a6b6dbfe1ccef8f13a7a0a04d8ec06499c0353014d5bfe47adf4
  SOURCE_SUBDIR none)
FetchContent_MakeAvailable(sodium_source)

set(SRC ${sodium_source_SOURCE_DIR}/src/libsodium)
configure_file(${sodium_source_SOURCE_DIR}/builds/msvc/version.h ${CMAKE_BINARY_DIR}/made/sodium/version.h COPYONLY)
file(GLOB_RECURSE FILES ${SRC}/*.c)

add_library(sodium SHARED ${FILES})
# A few files at a time: one per core runs out of memory on a computer with 8 GB.
set_property(GLOBAL PROPERTY JOB_POOLS few=3)
set_target_properties(sodium PROPERTIES JOB_POOL_COMPILE few)
target_include_directories(sodium PRIVATE ${CMAKE_BINARY_DIR}/made ${CMAKE_BINARY_DIR}/made/sodium ${SRC}/include ${SRC}/include/sodium)
# The flags are those of libsodium's own build.zig, for Linux.
target_compile_options(sodium PRIVATE -O2 -fvisibility=hidden -fno-strict-aliasing -fno-strict-overflow -fwrapv -flax-vector-conversions -Werror=vla -fstack-protector-strong -Wno-unused-command-line-argument)
target_compile_definitions(sodium PRIVATE
  _GNU_SOURCE=1 CONFIGURED=1 NATIVE_LITTLE_ENDIAN=1 TLS=_Thread_local ASM_HIDE_SYMBOL=.hidden
  HAVE_ATOMIC_OPS=1 HAVE_C11_MEMORY_FENCES=1 HAVE_GCC_MEMORY_FENCES=1 HAVE_INLINE_ASM=1 HAVE_INTTYPES_H=1 HAVE_STDINT_H=1
  HAVE_CATCHABLE_ABRT=1 HAVE_CATCHABLE_SEGV=1 HAVE_CLOCK_GETTIME=1 HAVE_GETAUXVAL=1 HAVE_GETPID=1 HAVE_MADVISE=1 HAVE_MLOCK=1
  HAVE_MMAP=1 HAVE_MPROTECT=1 HAVE_NANOSLEEP=1 HAVE_POSIX_MEMALIGN=1 HAVE_PTHREAD=1 HAVE_RAISE=1 HAVE_SYSCONF=1
  HAVE_SYS_AUXV_H=1 HAVE_SYS_MMAN_H=1 HAVE_SYS_PARAM_H=1 HAVE_WEAK_SYMBOLS=1)
if(CMAKE_SIZEOF_VOID_P EQUAL 8)
  target_compile_definitions(sodium PRIVATE HAVE_TI_MODE=1)
endif()
if(ANDROID_ABI STREQUAL "arm64-v8a")
  target_compile_definitions(sodium PRIVATE HAVE_ARMCRYPTO=1)
endif()
# Android 15 phones with 16 KB memory pages.
target_link_options(sodium PRIVATE -Wl,-z,max-page-size=16384 -Wl,-z,defs)
