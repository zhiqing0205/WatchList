import { AddMediaSearch } from "../_components/search-media-dialog";

export default function SearchPage() {
  return <div className="mx-auto flex max-w-3xl flex-col gap-5">
    <h1 className="text-xl font-semibold">搜索添加影视</h1>
    <AddMediaSearch />
  </div>;
}
