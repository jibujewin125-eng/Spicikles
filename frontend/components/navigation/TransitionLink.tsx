"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { useNavigationActions } from "./NavigationTransitionProvider";
import { getPathnameFromHref } from "./navigation-utils";

type TransitionLinkProps = ComponentProps<typeof NextLink>;
type OnNavigate = NonNullable<TransitionLinkProps["onNavigate"]>;

export function TransitionLink({ href, onNavigate, ...props }: TransitionLinkProps) {
  const beginNavigation = useNavigationActions();

  const handleNavigate: OnNavigate = (event) => {
    let prevented = false;
    onNavigate?.({
      preventDefault: () => {
        prevented = true;
        event.preventDefault();
      },
    });

    if (prevented) {
      return;
    }

    const targetPath = getPathnameFromHref(href);
    if (targetPath) {
      beginNavigation(targetPath);
    }
  };

  return <NextLink {...props} href={href} onNavigate={handleNavigate} />;
}
