"use client";

import { useEffect, useState } from "react";
import EditorClient from "./editor-client";

export default function Home() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return <EditorClient />;
}
