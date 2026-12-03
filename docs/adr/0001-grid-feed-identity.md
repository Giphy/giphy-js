# The host owns Grid feed identity

A retained Grid represents one GIF feed. When search or filter identity changes, the host must create a new Grid instance, typically by changing its React key. Grid retains its paginator within a feed and does not detect feed changes from replacement props or reset pagination automatically; this preserves the existing pagination contract while keeping feed identity with the consumer that defines it.
