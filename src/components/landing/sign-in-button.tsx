"use client";

import { Button } from "@primer/react";
import { useFormStatus } from "react-dom";

export function SignInButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="large" loading={pending}>
      Sign in with GitHub
    </Button>
  );
}
