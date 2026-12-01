
import { ArrowUpRight } from 'lucide-react'

function StatCard({ title, value, icon: Icon }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#262626] bg-[#0A0A0A] p-5 transition-colors hover:border-[#444444]">

      {/* Left Section */}
      <div className="flex items-center gap-4">

        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#171717]">
          <Icon size={23} className="text-white" />
        </div>

        <div>
          <p className="text-sm text-[#A3A3A3]">
            {title}
          </p>

          <h2 className="mt-1 text-2xl font-semibold text-white">
            {value}
          </h2>
        </div>

      </div>

      {/* Right Arrow */}
      <ArrowUpRight
        size={20}
        className="text-[#737373]"
      />

    </div>
  )
}

export default StatCard
