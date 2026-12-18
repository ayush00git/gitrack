"use client";

import { DeviceDesktopIcon, GearIcon, MoonIcon, SignOutIcon, SunIcon } from "@primer/octicons-react";
import { ActionList, ActionMenu, Avatar, IconButton } from "@primer/react";
import Link from "next/link";
import { useTransition } from "react";
import { useThemePreference } from "./theme-context";
import { signOutOfGitrack } from "@/lib/auth/actions";
import type { CurrentUser } from "@/types/domain";

const THEMES = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "auto", label: "System", icon: DeviceDesktopIcon },
] as const;

export function UserMenu({ user }: { user: CurrentUser }) {
  const { preference, setPreference } = useThemePreference();
  const [isSigningOut, startSignOut] = useTransition();

  return (
    <ActionMenu>
      <ActionMenu.Anchor>
        <IconButton
          variant="invisible"
          aria-label={`Account menu for ${user.login}`}
          icon={() => <Avatar src={user.avatarUrl} size={20} alt="" />}
        />
      </ActionMenu.Anchor>
      <ActionMenu.Overlay width="small" align="end">
        <ActionList>
          <ActionList.Group selectionVariant="single">
            <ActionList.GroupHeading>Theme</ActionList.GroupHeading>
            {THEMES.map(({ value, label, icon: ThemeIcon }) => (
              <ActionList.Item
                key={value}
                selected={preference === value}
                onSelect={() => setPreference(value)}
              >
                <ActionList.LeadingVisual>
                  <ThemeIcon />
                </ActionList.LeadingVisual>
                {label}
              </ActionList.Item>
            ))}
          </ActionList.Group>
          <ActionList.Divider />
          <ActionList.LinkItem as={Link} href="/settings">
            <ActionList.LeadingVisual>
              <GearIcon />
            </ActionList.LeadingVisual>
            Account
          </ActionList.LinkItem>
          <ActionList.Item disabled={isSigningOut} onSelect={() => startSignOut(() => signOutOfGitrack())}>
            <ActionList.LeadingVisual>
              <SignOutIcon />
            </ActionList.LeadingVisual>
            Sign out
          </ActionList.Item>
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  );
}
