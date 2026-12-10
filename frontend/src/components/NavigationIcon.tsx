/** One 20px outline family keeps navigation consistent across platform fonts. */
export default function NavigationIcon({ title }: { title: string }) {
  const paths: Record<string, string> = {
    "길드원 평가": "M4 16V10M10 16V4M16 16V7",
    "길드원 관리": "M3 6h13l-3-3M17 14H4l3 3",
    "길드 챗봇": "M4 3.5h12a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H8L3 18V5a1.5 1.5 0 0 1 1-1.5ZM6.5 8h7M6.5 11h4",
    "변경 이력": "M10 5v5l3 2M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
    "길컨 일정표":
      "M5 3v4M15 3v4M3 8h14M4 5h12a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1",
    설정: "M4 5h12M4 10h12M4 15h12M7 3v4M13 8v4M8 13v4",
    계정: "M3 10h2M9 10h2M15 10h2",
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[title] ?? paths["계정"]} />
    </svg>
  );
}
