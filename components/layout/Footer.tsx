import Link from 'next/link';

// AI-assisted: isLoggedIn prop passed from layout via cookie check — zero network cost
export default function Footer({ isLoggedIn = false }: { isLoggedIn?: boolean }) {
  return (
    <footer className="border-t border-border bg-muted/50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-3xl grid-cols-1 gap-8 md:grid-cols-3 md:place-items-start md:justify-items-center">
          {/* --- Brand --- */}
          <div className="text-center md:max-w-xs">
            <h3 className="text-lg font-semibold text-foreground">The Binder</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Your digital archive for physical trading cards. Organise collections, track what
              you&apos;re missing, and export to TCGPlayer in one click.
            </p>
          </div>

          {/* --- Collect Links --- */}
          <div className="text-center">
            <h4 className="text-sm font-semibold text-foreground">Collect</h4>
            <ul className="mt-4 space-y-2">
              <li>
                <Link
                  href="/dashboard"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  My Collections
                </Link>
              </li>
              <li>
                <Link
                  href="/cards/search"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Card Search
                </Link>
              </li>
              <li>
                <Link
                  href="/premium"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Premium Plans
                </Link>
              </li>
            </ul>
          </div>

          {/* --- Account Links --- */}
          <div className="text-center">
            <h4 className="text-sm font-semibold text-foreground">Account</h4>
            <ul className="mt-4 space-y-2">
              {isLoggedIn ? (
                <li>
                  <Link
                    href="/dashboard"
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Dashboard
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link
                      href="/login"
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/signup"
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Create account
                    </Link>
                  </li>
                </>
              )}
              <li>
                <Link
                  href="/profile"
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Account Settings
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* --- Bottom Bar --- */}
        <div className="mt-12 border-t border-border pt-8 text-center">
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} The Binder. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
