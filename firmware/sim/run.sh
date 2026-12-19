#!/bin/sh
# Builds the real firmware three times (POST_ID 0, 1, 2) for a computer, and runs the tests.
# Needs g++ (Linux, Mac or Windows WSL). Run from anywhere: sh firmware/sim/run.sh
set -e
cd "$(dirname "$0")"
: > posts.inc
for id in 0 1 2; do
  echo "namespace post$id {" >> posts.inc
  echo "#define POST_ID $id" >> posts.inc
  grep -v '^#define POST_ID' ../HaltWave/HaltWave.ino | grep -v '^#include' >> posts.inc
  echo "#undef POST_ID" >> posts.inc
  echo "}" >> posts.inc
done
g++ -std=c++17 -O2 -I. -o firmware_test test.cpp
./firmware_test
