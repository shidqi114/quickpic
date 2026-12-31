import Photobooth from './Photobooth';

// One page, at an address that nobody can guess: next.config.ts. Nothing else is found here.
export const dynamicParams = false;
export const generateStaticParams = () => [{ key: process.env.BOOTH_ADDRESS! }];

/** The booth. src/proxy.ts shows it at /booth, to paired photoboxes only. */
export default function BoothPage() {
  return <Photobooth />;
}
