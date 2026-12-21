cmake_minimum_required(VERSION 3.22.1)
project("bnx_security" LANGUAGES CXX)

add_library(
    bnx_security
    SHARED
    bnx_security.cpp
)

find_library(
    log-lib
    log
)

target_link_libraries(
    bnx_security
    ${log-lib}
)
