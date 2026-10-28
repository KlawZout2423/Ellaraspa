import { PageTransition } from "@/components/motion";

export default function SiteTemplate({ children }: { children: React.ReactNode }) {
  return (
    <PageTransition>
      <div className="page-enter">
        {children}
      </div>
    </PageTransition>
  );
}
