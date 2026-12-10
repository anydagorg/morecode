/* The user's own test cases of a problem, shared by everything that shows or keeps one. */
import { type Api, type Schemas, unwrap } from "../../api/client";
import { listeners, perProblem } from "./perProblem";

export type TestCase = Schemas["TestCase"];

export interface CasesState {
  /** `undefined` until the server has answered once. */
  readonly cases?: readonly TestCase[];
  /** Why the last load failed. */
  readonly error?: string;
}

export class CustomCases {
  private state: CasesState = {};
  private loading = 0;
  private readonly changes = listeners();

  constructor(
    private readonly api: Api,
    private readonly slug: string,
  ) {}

  readonly subscribe = (listener: () => void) => this.changes.subscribe(listener);
  readonly snapshot = () => this.state;

  /** Asks the server again: the CLI and MCP change the cases too. */
  async load(): Promise<void> {
    this.loading += 1;
    const asked = this.loading;
    try {
      const cases = unwrap(
        await this.api.client.GET("/api/problems/{slug}/cases", {
          params: { path: { slug: this.slug } },
        }),
      );
      if (asked === this.loading) this.set({ cases });
    } catch (error) {
      if (asked !== this.loading) return;
      const reason = error instanceof Error ? error.message : String(error);
      this.set({ ...this.state, error: reason });
    }
  }

  /** Adds a case, or keeps a failing one of a recorded run. Throws the server's refusal. */
  async add(body: Schemas["NewCase"]): Promise<void> {
    const added = unwrap(
      await this.api.client.POST("/api/problems/{slug}/cases", {
        params: { path: { slug: this.slug } },
        body,
      }),
    );
    this.set({ cases: [...(this.state.cases ?? []), added] });
    await this.load();
  }

  async remove(id: number): Promise<void> {
    const result = await this.api.client.DELETE("/api/problems/{slug}/cases/{id}", {
      params: { path: { slug: this.slug, id } },
    });
    // 404: another client deleted it first.
    if (result.response.status !== 404) unwrap(result);
    this.set({ cases: (this.state.cases ?? []).filter((one) => one.id !== id) });
    await this.load();
  }

  private set(state: CasesState): void {
    this.state = state;
    this.changes.notify();
  }
}

export const customCases = perProblem((api, slug) => new CustomCases(api, slug));
