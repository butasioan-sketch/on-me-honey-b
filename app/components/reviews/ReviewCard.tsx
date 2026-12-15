"use client";

import StarRating from "./StarRating";

export type PublicReview = {
  id: string;
  name: string;
  rating: number;
  comment: string;
  locale?: string;
  createdAt: string;
};

export default function ReviewCard({ review }: { review: PublicReview }) {
  const date = new Date(review.createdAt).toLocaleDateString("de-DE", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <article
      style={{
        background: "var(--plt-surface)",
        border: "1px solid var(--plt-border-subtle)",
        borderRadius: "var(--plt-r-lg)",
        padding: "1.35rem 1.4rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "1rem",
        }}
      >
        <div>
          <p
            style={{
              color: "var(--plt-text)",
              fontWeight: 700,
              fontSize: "0.95rem",
              marginBottom: "0.35rem",
            }}
          >
            {review.name}
          </p>
          <StarRating rating={review.rating} size={16} />
        </div>
        <time
          style={{
            color: "var(--plt-text-ghost)",
            fontSize: "0.75rem",
            whiteSpace: "nowrap",
          }}
          dateTime={review.createdAt}
        >
          {date}
        </time>
      </div>
      <p
        style={{
          color: "var(--plt-text-secondary)",
          fontSize: "0.9rem",
          lineHeight: 1.65,
          margin: 0,
          whiteSpace: "pre-wrap",
        }}
      >
        {review.comment}
      </p>
    </article>
  );
}
