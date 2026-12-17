// swift-tools-version:6.0
import PackageDescription

let package = Package(
    name: "ReleaseKit",
    products: [
        .library(name: "ReleaseKit", targets: ["ReleaseKit"]),
    ],
    targets: [
        .target(name: "ReleaseKit"),
        .testTarget(name: "ReleaseKitTests", dependencies: ["ReleaseKit"]),
    ]
)
