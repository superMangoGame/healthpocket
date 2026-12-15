import { TrendExplorer } from "@/components/TrendExplorer";

export default function TrendsPage() {
  return (
    <>
      <header className="page-header">
        <div><h1 className="page-title">指标趋势</h1><p className="page-subtitle">按检查日期展示每次结果，只比较单位兼容的原始数据。</p></div>
      </header>
      <TrendExplorer />
    </>
  );
}

