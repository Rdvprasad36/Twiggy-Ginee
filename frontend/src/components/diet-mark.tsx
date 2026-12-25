"use client";

export function DietMark({
  type,
  jainFriendly = false,
  showLabel = false,
}: {
  type: "veg" | "egg" | "nonveg";
  jainFriendly?: boolean;
  showLabel?: boolean;
}) {
  if (type === "veg") {
    return (
      <span
        className="inline-flex items-center gap-1.5"
        aria-label={jainFriendly ? "Jain vegetarian" : "Vegetarian"}
      >
        <span
          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
          style={{ borderColor: "var(--leaf)" }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: "var(--leaf)" }}
          />
        </span>
        {showLabel && (
          <span className="text-xs font-medium" style={{ color: "var(--leaf)" }}>
            {jainFriendly ? "Jain Veg" : "Veg"}
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5"
      aria-label={type === "egg" ? "Contains egg" : "Non-vegetarian"}
    >
      <span
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
        style={{ borderColor: "var(--nonveg)" }}
      >
        <span
          className="h-0 w-0 border-l-[4px] border-r-[4px] border-b-[7px] border-l-transparent border-r-transparent"
          style={{ borderBottomColor: "var(--nonveg)" }}
        />
      </span>
      {showLabel && (
        <span className="text-xs font-medium" style={{ color: "var(--nonveg)" }}>
          {type === "egg" ? "Egg" : "Non-veg"}
        </span>
      )}
    </span>
  );
}
