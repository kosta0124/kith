'use client'
import React, { useEffect, useState } from 'react'
import { signedIn } from './api'

/** Header links: "Login | Join" for visitors, "My account" for signed-in members. */
export default function MemberNav() {
  const [inn, setIn] = useState(false)
  useEffect(() => { setIn(signedIn()) }, [])
  return inn ? (<><a href="/guide">Ask the guide</a><a href="/account">My account</a></>) : (<><a href="/login">Login</a><a href="/join">Join free</a></>)
}
