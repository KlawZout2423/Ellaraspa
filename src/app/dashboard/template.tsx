import { PageTransition } from "@/components/motion";

export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return (
    <PageTransition>
      <div className="page-enter">
        {children}
      </div>
    </PageTransition>
  );
}
