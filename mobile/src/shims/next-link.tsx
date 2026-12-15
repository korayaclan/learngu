import React from "react";
import { useMobileRouter } from "../router";

type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  replace?: boolean;
  prefetch?: boolean;
};

export default function Link({ href, replace, onClick, children, ...rest }: LinkProps) {
  const router = useMobileRouter();
  const isExternal = /^https?:\/\//i.test(href) || href.startsWith("mailto:");
  return (
    <a
      href={isExternal ? href : `#${href.startsWith("/") ? href : `/${href}`}`}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || isExternal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (replace) router.replace(href);
        else router.push(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
