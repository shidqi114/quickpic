import { Photo, Strip } from './parts';
import styles from './site.module.css';

/** What the booth does, as its own start screen shows it: a big print, a flash, and a strip that fills up. Plays once. */
export function StartPicture({ poses }: { poses: string[] }) {
  const at = (shot: number) => ({ '--shot': shot }) as React.CSSProperties;
  return (
    <div aria-hidden className="relative">
      <div className="p-[3%] pb-[11.5%] bg-white -rotate-3 shadow-[0_1.2rem_3rem_rgb(0_0_0/0.35)]">
        <div className="relative aspect-[4/3] overflow-hidden">
          {poses.map((pose, i) => (
            <Photo key={pose} name={pose} eager className={`absolute inset-0 ${i ? styles.pose : ''}`} style={at(i)} />
          ))}
          <div className={`absolute inset-0 bg-white ${styles.flash}`} />
        </div>
      </div>
      <div className={`absolute top-[-5%] right-[-22%] w-[31%] rotate-6 ${styles.drop}`}>
        <Strip photos={poses} line="QuickPic">
          {(pose, i) => <Photo name={pose} eager className={styles.taken} style={at(i)} />}
        </Strip>
      </div>
    </div>
  );
}
