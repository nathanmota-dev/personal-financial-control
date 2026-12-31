import type { FormEvent, TransitionStartFunction } from "react";

/**
 * Submits without a form `action`: React resets the fields after an action, which
 * erased what the user typed when the server refused it. The transition stays pending
 * until the request ends, so the button also blocks a second submission.
 */
export function submitInTransition(startTransition: TransitionStartFunction, onSubmit: (formData: FormData) => Promise<void>) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => onSubmit(formData));
  };
}
