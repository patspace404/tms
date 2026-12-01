import styles from "./dashboard.module.css";

export default function DashboardLoading() {
  return (
    <div className={styles.dashboard} role="status">
      <span className="sr-only">Loading dashboard</span>
      <div className={styles.pageHeading} aria-hidden="true">
        <div className={`${styles.placeholder} h-9 w-44`} />
      </div>
      <div className={`${styles.panel} mb-4 p-4`} aria-hidden="true">
        <div className={`${styles.placeholder} mb-3 h-6 w-40`} />
        <div className={`${styles.placeholder} h-8 w-2/3`} />
      </div>
      <div className={styles.metrics} aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={styles.metric}>
            <div className={`${styles.placeholder} mb-3 h-9 w-9`} />
            <div className={`${styles.placeholder} h-7 w-20`} />
          </div>
        ))}
      </div>
      <div className={styles.analyticsGrid} aria-hidden="true">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className={`${styles.panel} ${styles.loadingPanel}`}>
            <div className={`${styles.placeholder} h-6 w-36`} />
          </div>
        ))}
      </div>
    </div>
  );
}
