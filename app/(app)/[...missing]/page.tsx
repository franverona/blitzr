import { notFound } from 'next/navigation'

// Unmatched URLs would get the root not-found, outside the app's shell.
export default function Missing() {
  notFound()
}
